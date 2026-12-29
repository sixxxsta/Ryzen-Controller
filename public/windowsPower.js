const { execFile } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");
const exec = require("node:util").promisify(execFile);
const iconv = require("iconv-lite");

const guid = /[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/i;
const settings = {
  min: "893dee8e-2bef-41e0-89c6-b55d0929964c",
  max: "bc5038f7-23e0-4960-96da-33abaf5935ec",
  boost: "be337238-0d82-4146-a960-4f3749d470c7",
};
const sources = ["ac", "dc"];
const system = name => path.join(process.env.SystemRoot, "System32", name);
let codePage;
async function powercfg(...args) {
  const { stdout } = await exec(system("powercfg.exe"), args, {
    windowsHide: true,
    timeout: 10000,
    encoding: "buffer",
  });
  const result = stdout.toString("utf8");
  if (!result.includes("\uFFFD")) return result;
  // Hidden console processes may use the OEM code page instead of UTF-8.
  if (!codePage) {
    codePage = exec(
      system("reg.exe"),
      ["query", "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage", "/v", "OEMCP"],
      { windowsHide: true, timeout: 3000 }
    )
      .then(({ stdout }) => stdout.match(/OEMCP\s+REG_SZ\s+(\d+)/i)?.[1])
      .catch(() => null);
  }
  const encoding = "cp" + (await codePage);
  return iconv.encodingExists(encoding) ? iconv.decode(stdout, encoding) : result;
}

function check(ok, code = "invalid") {
  if (!ok) throw new Error(code);
}

function parsePlans(output) {
  const plans = [];
  for (const line of output.split(/\r?\n/)) {
    const id = line.match(guid)?.[0];
    if (!id) continue;
    const tail = line.slice(line.indexOf(id) + id.length).trim();
    plans.push({ id: id.toLowerCase(), name: tail.match(/^\((.*)\)\s*\*?$/)?.[1] || id, active: tail.endsWith("*") });
  }
  check(plans.filter(p => p.active).length === 1, "read");
  return plans;
}

function parseProcessorLimits(output) {
  const values = (output.match(/0x[0-9a-f]{8}\b/gi) || []).map(Number);
  const [min, max, step, ac, dc] = values;
  check(values.length === 5 && min === 0 && max === 100 && step === 1 && ac <= max && dc <= max, "read");
  return { ac, dc };
}

function parsePolicy(output) {
  const policy = { ac: {}, dc: {} };
  const blocks = output.split(new RegExp("(?=" + guid.source + ")", "i"));
  for (const [field, id] of Object.entries(settings)) {
    const block = blocks.find(block => block.toLowerCase().startsWith(id));
    if (field === "boost") {
      const pair = (block?.match(/0x[0-9a-f]{8}\b/gi) || []).map(Number);
      const supported = pair.length === 2 && pair.every(v => v <= 6);
      policy.ac.boost = supported ? pair[0] : null;
      policy.dc.boost = supported ? pair[1] : null;
    } else {
      check(block, "read");
      const pair = parseProcessorLimits(block);
      for (const source of sources) policy[source][field] = pair[source];
    }
  }
  return policy;
}

function validate(policy, current) {
  for (const source of sources) {
    const { min, max, boost } = policy?.[source] || {};
    check(Number.isInteger(min) && Number.isInteger(max) && min >= 0 && max <= 100 && min <= max);
    check(current[source].boost === null ? boost === null : Number.isInteger(boost) && boost >= 0 && boost <= 6);
  }
}

function same(a, b) {
  return sources.every(s => Object.keys(settings).every(k => a[s][k] === b?.[s]?.[k]));
}

// Expand the range before narrowing it. Reversing this sequence is safe for rollback.
function changes(from, to) {
  const steps = [];
  for (const s of sources) {
    const order = to[s].max < from[s].min ? ["min", "max", "boost"] : ["max", "min", "boost"];
    for (const k of order) {
      if (from[s][k] !== to[s][k]) steps.push({ source: s, field: k, before: from[s][k], after: to[s][k] });
    }
  }
  return steps;
}

async function importCpu(file, current) {
  check((await fs.stat(file)).size <= 16384);
  const data = JSON.parse(await fs.readFile(file, "utf8"));
  check(data?.format === "ryzen-controller-cpu-v1");
  const policy = {};
  for (const source of sources) {
    const { min, max, boost } = data.policy?.[source] || {};
    const supported = current[source].boost;
    policy[source] = { min, max, boost: supported === null ? null : boost === null ? supported : boost };
  }
  validate(policy, current);
  return policy;
}

async function nativePlan(run, file, id) {
  // A failed /export can leave an empty file. Never run it on the user's destination.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ryzen-plan-"));
  const temp = path.join(dir, "backup.pow");
  try {
    if (id) {
      await run("/export", temp, id);
      check((await fs.stat(temp)).size > 0, "backup");
      await fs.copyFile(temp, file);
    } else {
      await run("/import", file);
    }
  } catch (error) {
    if (/0x0*522\b/i.test(String(error.stderr))) throw new Error("privilege");
    throw error;
  } finally {
    await fs.unlink(temp).catch(() => {});
    await fs.rmdir(dir).catch(() => {});
  }
}

function createPowerManager(store, run = powercfg) {
  let busy = false;
  const active = async () => (await run("/getactivescheme")).match(guid)?.[0].toLowerCase();
  const readPolicy = async id => parsePolicy(await run("/qh", id, "SUB_PROCESSOR"));
  async function snapshot() {
    const plans = parsePlans(await run("/list"));
    const id = plans.find(plan => plan.active).id;
    const policy = await readPolicy(id);
    return { id, plans, policy, backup: store.get("windowsBackup." + id) || null };
  }

  async function changePolicy(state, request) {
    const { id, policy, backup } = state;
    const restore = request.action === "restore";
    const next = restore ? backup : request.policy;
    check(same(policy, request.expected), "stale");
    validate(next, policy);
    const steps = changes(policy, next);
    const key = "windowsBackup." + id;
    if (!steps.length && !restore) return;
    check((await active()) === id, "stale");
    if (!backup) {
      store.set(key, policy);
      check(same(policy, store.get(key)), "backup");
    }
    const write = (step, value) =>
      run("/set" + step.source + "valueindex", id, "SUB_PROCESSOR", settings[step.field], String(value));
    const attempted = [];
    try {
      for (const step of steps) {
        attempted.push(step);
        await write(step, step.after);
      }
      check((await active()) === id, "stale");
      if (steps.length) await run("/setactive", id);
      check(same(next, await readPolicy(id)), "write");
      check((await active()) === id, "stale");
    } catch (error) {
      let failed = false;
      for (const step of attempted.reverse()) {
        try {
          await write(step, step.before);
        } catch {
          failed = true;
        }
      }
      try {
        if ((await active()) === id) await run("/setactive", id);
        check(same(policy, await readPolicy(id)));
      } catch {
        failed = true;
      }
      check(!failed, "rollback");
      throw new Error(error.message === "stale" ? "stale" : "write");
    }
    if (restore) store.delete(key);
  }

  async function switchPlan(id, target) {
    check((await active()) === id, "stale");
    await run("/setactive", target);
    check((await active()) === target, "stale");
  }

  async function activate(id, target) {
    check(!busy, "busy");
    busy = true;
    try {
      const plans = parsePlans(await run("/list"));
      check(plans.some(p => p.id === target));
      await switchPlan(id, target);
    } finally {
      busy = false;
    }
  }

  async function perform(request, chooseFile) {
    check(!busy, "busy");
    if (request?.action === "read") return snapshot();
    busy = true;
    try {
      const plans = parsePlans(await run("/list"));
      const id = plans.find(plan => plan.active).id;
      check(request?.id === id, "stale");
      const target = plans.find(plan => plan.id === request.target);
      switch (request.action) {
        case "apply":
        case "restore":
          await changePolicy({ id, policy: await readPolicy(id), backup: store.get("windowsBackup." + id) }, request);
          break;
        case "activate":
          check(target);
          await switchPlan(id, target.id);
          break;
        case "export":
        case "import": {
          const exporting = request.action === "export";
          check(!exporting || target);
          const file = await chooseFile(exporting, target?.id);
          if (!file) return null;
          const ext = path.extname(file).toLowerCase();
          check(path.isAbsolute(file) && [".pow", ".json"].includes(ext));
          if (ext === ".pow") {
            await nativePlan(run, file, exporting ? target.id : null);
          } else if (exporting) {
            const data = {
              format: "ryzen-controller-cpu-v1",
              name: target.name,
              id: target.id,
              policy: await readPolicy(target.id),
            };
            await fs.writeFile(file, JSON.stringify(data, null, 2));
            return { ...(await snapshot()), cpuExported: true };
          } else {
            const state = await snapshot();
            check(state.id === id, "stale");
            return { ...state, preview: await importCpu(file, state.policy) };
          }
          break;
        }
        default:
          throw new Error("invalid");
      }
      return await snapshot();
    } finally {
      busy = false;
    }
  }
  return { perform, active, activate };
}

module.exports = { createPowerManager, parsePlans, parsePolicy, parseProcessorLimits, changes };
