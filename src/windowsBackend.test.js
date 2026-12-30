const { createPowerManager, parsePlans, parsePolicy } = require("../public/windowsPower");
const { utilization, totals } = require("../public/windowsMonitor");
const id = "6d930714-4c74-4d5b-8820-9b3eb3d03332";
const other = "381b4222-f694-41f0-9685-ff5bb260df2e";
const keys = {
  min: "893dee8e-2bef-41e0-89c6-b55d0929964c",
  max: "bc5038f7-23e0-4960-96da-33abaf5935ec",
  boost: "be337238-0d82-4146-a960-4f3749d470c7",
};
const initial = { ac: { min: 100, max: 100, boost: 2 }, dc: { min: 5, max: 95, boost: 2 } };
const quiet = { ac: { min: 5, max: 85, boost: 0 }, dc: { min: 5, max: 70, boost: 0 } };
const action = { action: "apply", id, expected: initial, policy: quiet };
const hex = n => "0x" + n.toString(16).padStart(8, "0");
const output = policy =>
  Object.keys(keys)
    .map(
      k =>
        keys[k] +
        " " +
        (k === "boost" ? "" : "0x00000000 0x00000064 0x00000001 ") +
        hex(policy.ac[k]) +
        " " +
        hex(policy.dc[k])
    )
    .join("\n");

function fixture(fail, store = new Map()) {
  const values = JSON.parse(JSON.stringify(initial));
  const writes = [];
  let active = id;
  const run = async (command, target, sub, guid, value) => {
    if (command === "/list") return [id, other].map(p => p + " (CS2 (Cursor))" + (p === active ? " *" : "")).join("\n");
    if (command === "/qh") return output(values);
    if (command === "/getactivescheme") return active;
    writes.push([command, target, guid, value]);
    if (fail?.(writes.length)) throw new Error("test failure");
    if (command === "/setactive") active = target;
    if (command.endsWith("valueindex")) {
      const field = Object.keys(keys).find(k => keys[k] === guid);
      const side = values[command.slice(4, 6)];
      side[field] = Number(value);
      if (side.min > side.max) throw new Error("invalid range");
    }
  };
  return { manager: createPowerManager(store, run), store, values, writes };
}

test("duplicate names do not collapse plan identities", () => {
  const plans = parsePlans("Схема: " + id + "  (План (1)) *\r\nСхема: " + other + "  (План (1))");
  expect(plans).toEqual([
    { id, name: "План (1)", active: true },
    { id: other, name: "План (1)", active: false },
  ]);
  expect(() => parsePlans("none")).toThrow();
});

test("missing boost support leaves the CPU range available", () => {
  const result = parsePolicy(output(initial).split(keys.boost)[0]);
  expect(result.ac).toEqual({ min: 100, max: 100, boost: null });
  expect(result.dc.boost).toBeNull();
});

test("limit changes preserve a valid range and can be restored across sessions", async () => {
  const f = fixture();
  const result = await f.manager.perform(action);
  expect(f.writes[0]).toEqual(["/setacvalueindex", id, keys.min, "5"]);
  expect(result.policy).toEqual(quiet);
  expect(result.backup).toEqual(initial);
  const updated = { ...quiet, dc: { ...quiet.dc, max: 80 } };
  await f.manager.perform({ ...action, expected: quiet, policy: updated });
  expect(f.store.get("windowsBackup." + id)).toEqual(initial);
  const restored = await f.manager.perform({ action: "restore", id, expected: updated });
  expect(restored.policy).toEqual(initial);
  expect(restored.backup).toBeNull();
});

test.each([
  { id: other },
  { expected: quiet },
  { policy: { ac: { ...quiet.ac, max: 101 }, dc: quiet.dc } },
  { policy: { ac: { ...quiet.ac, boost: "0" }, dc: quiet.dc } },
  { policy: { ac: { min: 60, max: 30, boost: 2 }, dc: quiet.dc } },
  { action: "activate", target: "/delete" },
  { action: "delete", target: id },
])("rejects stale or invalid requests before writing %p", async invalid => {
  const f = fixture();
  await expect(f.manager.perform({ ...action, ...invalid })).rejects.toThrow();
  expect(f.writes).toHaveLength(0);
});

test("partial failure rolls back in reverse order", async () => {
  const f = fixture(n => n === 3);
  await expect(f.manager.perform(action)).rejects.toThrow("write");
  expect(f.values).toEqual(initial);
  expect(f.store.get("windowsBackup." + id)).toEqual(initial);
});

test("failed rollback is distinct from a recovered error", async () => {
  const f = fixture(n => n >= 3);
  await expect(f.manager.perform(action)).rejects.toThrow("rollback");
});

test("cancelled file picker and overlapping actions do not mutate plans", async () => {
  const f = fixture();
  const first = f.manager.perform({ action: "export", id, target: id }, async () => null);
  await expect(f.manager.perform(action)).rejects.toThrow("busy");
  expect(await first).toBeNull();
  expect(f.writes).toHaveLength(0);
});

test("a switch requires an existing GUID and leaves the settings unchanged", async () => {
  const f = fixture();
  expect((await f.manager.perform({ action: "activate", id, target: other })).id).toBe(other);
  expect(f.writes.map(args => args.slice(0, 2))).toEqual([["/setactive", other]]);
});

test("monitor uses elapsed CPU time and skips the first and empty intervals", () => {
  const sample = totals([{ times: { idle: 40, user: 45, sys: 12, nice: 1, irq: 2 } }]);
  expect(utilization(null, sample)).toBeNull();
  expect(utilization(sample, sample)).toBeNull();
  expect(utilization(sample, { total: 200, idle: 120 })).toBe(20);
});

const { createGameRule } = require("../public/windowsGame");
test("a game rule starts only by request and restores the previous plan on stop", async () => {
  const f = fixture();
  const detect = jest.fn().mockResolvedValue(true);
  const rule = createGameRule(f.manager, () => {}, detect);
  expect(detect).not.toHaveBeenCalled();
  await rule.start({ exe: "cs2.exe", target: other });
  expect(await f.manager.active()).toBe(other);
  expect(rule.status().previous).toBe(id);
  await rule.stop();
  expect(await f.manager.active()).toBe(id);
  expect(rule.status()).toBeNull();
});
test("a manual plan switch takes precedence over game cleanup", async () => {
  const f = fixture();
  const rule = createGameRule(
    f.manager,
    () => {},
    async () => true
  );
  await rule.start({ exe: "Game 2.exe", target: other });
  await f.manager.activate(other, id);
  await rule.stop();
  expect(f.writes).toHaveLength(2);
});
test("a missing game never switches plans and arbitrary process filters are rejected", async () => {
  const f = fixture();
  const rule = createGameRule(
    f.manager,
    () => {},
    async () => false
  );
  await expect(rule.start({ exe: "*.exe", target: other })).rejects.toThrow("invalid");
  await rule.start({ exe: "cs2.exe", target: other });
  await rule.stop();
  expect(f.writes).toHaveLength(0);
});
test("a missing backup prevents all writes", async () => {
  const f = fixture(undefined, { set: () => {}, get: () => undefined });
  await expect(f.manager.perform(action)).rejects.toThrow("backup");
  expect(f.writes).toHaveLength(0);
});
test("a duplicate .pow import does not specify a GUID or switch plans", async () => {
  const f = fixture();
  const file = require("path").resolve("Backup.pow");
  await f.manager.perform({ action: "import", id }, async () => file);
  expect(f.writes).toEqual([["/import", file, undefined, undefined]]);
});

test("CPU JSON round trip previews settings and rejects malformed ranges without writing", async () => {
  const fs = require("node:fs/promises");
  const path = require("node:path");
  const dir = await fs.mkdtemp(path.join(require("os").tmpdir(), "ryzen-test-"));
  const file = path.join(dir, "cpu.json");
  const f = fixture();
  try {
    const exported = await f.manager.perform({ action: "export", id, target: id }, async () => file);
    expect(exported.cpuExported).toBe(true);
    const result = await f.manager.perform({ action: "import", id }, async () => file);
    expect(result.preview).toEqual(initial);
    const data = JSON.parse(await fs.readFile(file, "utf8"));
    data.policy.ac.max = 999;
    await fs.writeFile(file, JSON.stringify(data));
    await expect(f.manager.perform({ action: "import", id }, async () => file)).rejects.toThrow("invalid");
    expect(f.writes).toHaveLength(0);
  } finally {
    await fs.unlink(file);
    await fs.rmdir(dir);
  }
});
test("failed full export keeps the selected destination intact", async () => {
  const f = fixture(n => n === 1);
  const target = require("path").resolve("existing.pow");
  await expect(f.manager.perform({ action: "export", id, target: id }, async () => target)).rejects.toThrow();
  expect(f.writes[0][1]).not.toBe(target);
});
test("applying a tray profile backs up the active policy and restores it", async () => {
  const { applyProfile } = require("../public/windowsTray");
  const f = fixture();
  const state = await applyProfile(f.manager, { policy: quiet });
  expect(state.policy).toEqual(quiet);
  expect(state.backup).toEqual(initial);
  expect((await f.manager.perform({ action: "restore", id, expected: quiet })).policy).toEqual(initial);
});

test("restarting after the game ends restores the plan once", async () => {
  const f = fixture();
  const journal = new Map();
  const original = createGameRule(
    f.manager,
    () => {},
    async () => true,
    journal
  );
  await original.start({ exe: "cs2.exe", target: other });
  const snapshot = new Map(journal);
  await original.stop();
  await f.manager.activate(id, other);
  const restored = createGameRule(
    f.manager,
    () => {},
    async () => false,
    snapshot
  );
  await restored.recover();
  expect(await f.manager.active()).toEqual(id);
  expect(snapshot.size).toBe(0);
  expect(restored.status()).toBeNull();
});
test("recovery waits for a running game and respects a manual switch", async () => {
  const f = fixture();
  await f.manager.activate(id, other);
  const entry = { exe: "cs2.exe", previous: id, target: other };
  const store = new Map([["windowsPendingGame", entry]]);
  const restored = createGameRule(
    f.manager,
    () => {},
    async () => true,
    store
  );
  await restored.recover();
  expect(await f.manager.active()).toEqual(other);
  await f.manager.activate(other, id);
  await restored.stop();
  expect(f.writes).toHaveLength(2);
  expect(store.size).toBe(0);
  store.set("windowsPendingGame", entry);
  await restored.recover();
  expect(restored.status()).toBeNull();
  expect(f.writes).toHaveLength(2);
});
test("failed recovery keeps the plan for retry", async () => {
  const f = fixture(i => i === 2);
  await f.manager.activate(id, other);
  const store = new Map([["windowsPendingGame", { exe: "cs2.exe", previous: id, target: other }]]);
  const restored = createGameRule(
    f.manager,
    () => {},
    async () => false,
    store
  );
  await restored.recover();
  expect(restored.status().error).toBe(true);
  expect(store.size).toBe(1);
  await restored.stop();
  expect(await f.manager.active()).toBe(id);
  expect(store.size).toBe(0);
});
