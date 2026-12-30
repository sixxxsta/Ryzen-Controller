const { execFile } = require("node:child_process");
const path = require("node:path");
const exec = require("node:util").promisify(execFile);

async function running(exe) {
  const { stdout } = await exec(
    path.join(process.env.SystemRoot, "System32", "tasklist.exe"),
    ["/fi", "IMAGENAME eq " + exe, "/fo", "csv", "/nh"],
    { windowsHide: true, timeout: 5000 }
  );
  return stdout.split(/\r?\n/).some(line => line.toLowerCase().startsWith('"' + exe.toLowerCase() + '",'));
}

const recoveryKey = "windowsPendingGame";
const validExe = exe => typeof exe === "string" && /^[a-z0-9][a-z0-9._ -]{0,100}\.exe$/i.test(exe);
function createGameRule(power, notify, detect = running, store = new Map()) {
  let rule = null,
    timer,
    pending;
  function publish(value) {
    if (!value?.previous) store.delete(recoveryKey);
    rule = value;
    notify(rule);
    return rule;
  }
  async function restore() {
    if (rule?.previous && (await power.active()) === rule.target) {
      await power.activate(rule.target, rule.previous);
    }
  }
  async function tick() {
    const found = await detect(rule.exe);
    if (rule.previous) {
      if ((await power.active()) !== rule.target) return publish(null);
      if (!found) {
        await restore();
        publish(rule.recovering ? null : { ...rule, previous: null });
      }
    } else if (found) {
      const previous = await power.active();
      if (previous !== rule.target) {
        // Write ahead so an abrupt exit immediately after /setactive is recoverable.
        const entry = { exe: rule.exe, target: rule.target, previous };
        store.set(recoveryKey, entry);
        const saved = store.get(recoveryKey);
        if (!saved || saved.previous !== previous || saved.target !== rule.target || saved.exe !== rule.exe)
          throw new Error("backup");
        rule = entry;
        await power.activate(previous, rule.target);
        publish(rule);
      }
    }
  }
  async function poll() {
    try {
      await tick();
    } catch {
      try {
        await restore();
        publish({ ...rule, previous: null, error: true });
      } catch {
        publish({ ...rule, error: true });
      }
    }
    if (rule && !rule.error) timer = setTimeout(schedule, 6000);
  }
  function schedule() {
    pending = poll();
  }
  async function start({ exe, target }) {
    if (rule || !validExe(exe)) throw new Error("invalid");
    const { plans } = await power.perform({ action: "read" });
    if (rule || !plans.some(p => p.id === target && !p.active)) throw new Error("invalid");
    publish({ exe, target, previous: null });
    schedule();
    await pending;
    return rule;
  }
  async function stop() {
    await pending;
    clearTimeout(timer);
    await restore();
    return publish(null);
  }
  async function recover() {
    const saved = store.get(recoveryKey);
    if (!saved || rule) return;
    const { exe, previous, target } = saved;
    const valid = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
    if (!validExe(exe) || !valid(previous) || !valid(target) || previous === target) {
      store.delete(recoveryKey);
      return;
    }
    rule = { exe, previous, target, recovering: true };
    async function resume() {
      if ((await power.active()) !== target) return publish(null);
      if (await detect(exe)) {
        publish(rule);
        timer = setTimeout(schedule, 6000);
      } else {
        await restore();
        publish(null);
      }
    }
    pending = resume().catch(() => publish({ ...rule, error: true }));
    await pending;
  }
  return { start, stop, recover, status: () => rule };
}

module.exports = { createGameRule };
