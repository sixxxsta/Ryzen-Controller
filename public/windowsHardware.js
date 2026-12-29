const { execFile } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");

// The bundled systeminformation version relies on wmic.exe. Query just the
// properties used by the UI and preset matching in one read-only CIM session.
const query = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
@{
  system = Get-CimInstance Win32_ComputerSystemProduct | Select-Object -First 1 Vendor, Name, Version
  bios = Get-CimInstance Win32_BIOS | Select-Object -First 1 SMBIOSBIOSVersion
  cpu = Get-CimInstance Win32_Processor | Select-Object -First 1 Name, MaxClockSpeed, NumberOfCores, NumberOfLogicalProcessors
  gpu = @(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name)
} | ConvertTo-Json -Compress -Depth 3
`;

async function readWindowsHardware() {
  const executable = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const { stdout } = await promisify(execFile)(executable, ["-NoProfile", "-NonInteractive", "-Command", query], {
    windowsHide: true,
    timeout: 15000,
  });
  const { system, bios, cpu, gpu } = JSON.parse(stdout.trim());
  const brand = cpu.Name.trim();
  const manufacturer = brand.match(/^(AMD|Intel)\b/i)?.[0] || "";
  return {
    system: { manufacturer: system.Vendor, model: system.Name, version: system.Version },
    bios: { version: bios.SMBIOSBIOSVersion },
    cpu: {
      manufacturer,
      brand: brand.slice(manufacturer.length).trim(),
      speedmax: (cpu.MaxClockSpeed / 1000).toFixed(2),
      physicalCores: cpu.NumberOfCores,
      cores: cpu.NumberOfLogicalProcessors,
    },
    graphics: { controllers: gpu.map(model => ({ model })) },
    mem: { total: os.totalmem() },
  };
}

module.exports = { readWindowsHardware };
