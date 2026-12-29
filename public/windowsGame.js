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

// Session only. Track a single process name and never undo a manual change.
function createGameRule(power, notify, detect = running) {
  let rule = null,
    timer,
    pending;
  function publish(value) {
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
        publish({ ...rule, previous: null });
      }
    } else if (found) {
      const previous = await power.active();
      if (previous !== rule.target) {
        rule = { ...rule, previous };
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
    if (rule || typeof exe !== "string" || !/^[a-z0-9][a-z0-9._ -]{0,100}\.exe$/i.test(exe)) throw new Error("invalid");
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
  return { start, stop, status: () => rule };
}

module.exports = { createGameRule };
