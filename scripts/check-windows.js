const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const asar = require("@electron/asar");
const root = path.resolve(__dirname, "../dist/win-unpacked");
const archive = path.join(root, "resources/app.asar");
const forbidden = /winring|inpout|ryzenadj\.(exe|dll)|\.sys$/i;
assert.deepEqual(
  asar.listPackage(archive).filter(f => forbidden.test(f)),
  []
);
assert.deepEqual(
  fs.readdirSync(root, { recursive: true }).filter(f => forbidden.test(f)),
  []
);
for (const name of [
  "electron.js",
  "preload.js",
  "windowsPower.js",
  "windowsMonitor.js",
  "windowsGame.js",
  "windowsTray.js",
  "windowsThermal.js",
]) {
  assert.ok(
    asar.extractFile(archive, "build/" + name).equals(fs.readFileSync(path.resolve(__dirname, "../build", name))),
    name
  );
}
for (const file of ["Thermal.exe", "RyzenSMU.bin", "COPYING", "NOTICE.txt", "RyzenSMU.p"]) {
  const resource = fs.readFileSync(path.join(root, "resources/thermal", file));
  assert.ok(resource.equals(fs.readFileSync(path.join(__dirname, "../dist/thermal", file))), file);
}
const exe = fs.readFileSync(path.join(root, "Ryzen Controller.exe")).toString("latin1");
assert.match(exe, /<requestedExecutionLevel level="asInvoker"/);
console.log("Windows package verified.");
