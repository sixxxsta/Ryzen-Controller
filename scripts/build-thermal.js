// Produce only the first-party adapter and one unmodified signed module.
// No installer, driver or PawnIO DLL is downloaded or bundled.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist/thermal");
const base = "https://github.com/namazso/PawnIO.Modules";
const archive = "https://github.com/namazso/PawnIO.Modules/releases/download/0.2.12/release_0_2_12.zip";
const source = "https://raw.githubusercontent.com/namazso/PawnIO.Modules/0.2.12/RyzenSMU.p";
const run = script =>
  execFileSync(
    path.join(process.env.SystemRoot, "System32/WindowsPowerShell/v1.0/powershell.exe"),
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; " + script,
    ],
    { cwd: root, stdio: "inherit" }
  );
function matches(file, hash) {
  return (
    fs.existsSync(file) &&
    createHash("sha256")
      .update(fs.readFileSync(file))
      .digest("hex") === hash
  );
}
function download(file, url, hash) {
  const full = path.join(root, file);
  if (!matches(full, hash)) run("Invoke-WebRequest -UseBasicParsing -Uri '" + url + "' -OutFile '" + file + "'");
  if (!matches(full, hash)) throw new Error("Checksum mismatch: " + file);
}
fs.mkdirSync(output, { recursive: true });
download("dist/modules.zip", archive, "09698897ce19b92f1043a2e322cfcf0b1fe823e0b576971b178a65244fb0af9d");
download("dist/thermal/RyzenSMU.p", source, "1aed03fe369afc49cf154a83bde104920a34bc37872c68190d686b99f34de7b5");
run(
  "Add-Type -AssemblyName System.IO.Compression.FileSystem; " +
    "$zip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path 'dist/modules.zip')); " +
    "try { foreach ($file in 'RyzenSMU.bin','COPYING') { [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($file), (Join-Path (Resolve-Path 'dist/thermal') $file), $true) } } finally { $zip.Dispose() }"
);
if (!matches(path.join(output, "RyzenSMU.bin"), "301d9ca397108e09f31bfbd5ac4c9bb4f352a5de68532c32db3ba7ddcde93450"))
  throw new Error("Unexpected RyzenSMU module");
fs.writeFileSync(
  path.join(output, "NOTICE.txt"),
  "RyzenSMU.bin and RyzenSMU.p from PawnIO.Modules 0.2.12\nCopyright (C) 2025 namazso. LGPL-2.1-or-later. See COPYING.\n" +
    base +
    "/tree/0.2.12\n"
);
execFileSync(
  path.join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
  [
    "/nologo",
    "/optimize+",
    "/target:winexe",
    "/platform:x64",
    "/out:" + path.join(output, "Thermal.exe"),
    path.join(root, "native/Thermal.cs"),
  ],
  { cwd: root, stdio: "inherit" }
);
