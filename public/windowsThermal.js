const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

const backupKey = "thermalBackup7535";
const valid = n => Number.isInteger(n) && n >= 60 && n <= 95;
const failures = {
  2: "invalid",
  3: "unsupported",
  4: "missing",
  5: "integrity",
  6: "busy",
  7: "denied",
  8: "sensor",
  9: "cancelled",
  10: "rejected",
  11: "reverted",
  12: "unconfirmed",
  13: "stale",
  14: "failed",
};
function decodeResult(code) {
  if (!Number.isInteger(code) || code < 100000000) return { error: failures[code] || "failed" };
  const previous = Math.floor((code - 100000000) / 100000);
  const limit = Math.floor(code / 1000) % 100;
  const temperature = (code % 1000) / 5;
  if (!valid(previous) || !valid(limit) || temperature <= 0 || temperature > 120) return { error: "unconfirmed" };
  return { previous, limit, temperature };
}

function createThermalManager(store, invoke) {
  let busy = false;
  async function perform(request) {
    if (busy) return { error: "busy" };
    busy = true;
    try {
      const action = request?.action;
      const backup = store.get(backupKey);
      const hasBackup = valid(backup?.original) && valid(backup?.last);
      if (action === "status") return { original: hasBackup ? backup.original : null };
      if (!["read", "apply", "restore"].includes(action)) return { error: "invalid" };
      if (action === "restore" && !hasBackup) return { error: "stale" };
      const target = action === "restore" ? backup.original : request.limit;
      const expected = hasBackup ? backup.last : request.expected;
      if (action === "apply" && hasBackup && request.expected !== undefined && request.expected !== expected)
        return { error: "stale" };
      const writing = action !== "read";
      if (writing && (!valid(target) || (expected !== undefined && !valid(expected)))) return { error: "invalid" };
      // Only a verified original can be restored. An initial click can only lower Tctl.
      if (action === "apply" && target > (hasBackup ? backup.original : expected ?? 95)) return { error: "ceiling" };
      const result = decodeResult(await invoke(writing ? ["apply", String(target), String(expected ?? 0)] : ["read"]));
      if (result.error) return result;
      if (writing && (result.limit !== target || (expected !== undefined && expected !== result.previous)))
        return { error: "unconfirmed" };
      let original = hasBackup ? backup.original : null;
      // A manual or firmware change invalidates our restore point.
      if (!writing && hasBackup && result.limit !== backup.last) {
        store.delete(backupKey);
        original = null;
      }
      if (writing) {
        if (original === null && result.previous !== result.limit) original = result.previous;
        try {
          if (result.limit === original) {
            store.delete(backupKey);
            original = null;
          } else if (original !== null) {
            store.set(backupKey, { original, last: result.limit });
            if (store.get(backupKey)?.original !== original) throw new Error("backup");
          }
        } catch {
          return { ...result, error: "backup", original };
        }
      }
      return { ...result, original };
    } catch {
      return { error: "failed" };
    } finally {
      busy = false;
    }
  }
  return { perform };
}

function registerThermal({ app, ipcMain, store, isTrustedRenderer }) {
  const dir = app.isPackaged
    ? path.join(process.resourcesPath, "thermal")
    : path.join(app.getAppPath(), "dist/thermal");
  const exe = path.join(dir, "Thermal.exe");
  const manager = createThermalManager(
    store,
    args =>
      new Promise((resolve, reject) => {
        const child = spawn(exe, args, { cwd: dir, windowsHide: true, stdio: "ignore" });
        child.once("error", reject);
        child.once("exit", resolve);
      })
  );
  ipcMain.handle("windows:thermal", (event, request) => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (process.arch !== "x64" || !/\bRyzen 5 7535HS\b/i.test(os.cpus()[0]?.model || ""))
      return { error: "unsupported" };
    if (!fs.existsSync("C:/Program Files/PawnIO/PawnIOLib.dll")) return { error: "missing" };
    if (!fs.existsSync(exe) || !fs.existsSync(path.join(dir, "RyzenSMU.bin"))) return { error: "incomplete" };
    return manager.perform(request);
  });
}
module.exports = { registerThermal, createThermalManager, decodeResult };
