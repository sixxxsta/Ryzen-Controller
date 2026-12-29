const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");

// A single reader answers one fixed query per tick. No command text is read from stdin.
// Do not substitute ACPI thermal zones or battery drain for CPU package sensors.
const script = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
while ($null -ne [Console]::ReadLine()) {
  $perf = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"
  $sensors = Get-CimInstance -Namespace root\LibreHardwareMonitor -ClassName Sensor |
    Where-Object { $_.Identifier -match '^/(amdcpu|intelcpu)/0/' }
  $temp = $sensors | Where-Object { $_.SensorType -eq 'Temperature' -and $_.Name -match 'Tctl|Tdie|CPU Package' } | Select-Object -First 1
  $power = $sensors | Where-Object { $_.SensorType -eq 'Power' -and $_.Name -match 'CPU Package|Package Power' } | Select-Object -First 1
  $data = @{ frequency = $perf.ProcessorFrequency; temperature = $temp.Value; watts = $power.Value }
  [Console]::WriteLine(($data | ConvertTo-Json -Compress))
}
`;

function totals(cpus) {
  let total = 0,
    idle = 0;
  for (const { times } of cpus) {
    total += times.user + times.nice + times.sys + times.idle + times.irq;
    idle += times.idle;
  }
  return { total, idle };
}

function utilization(previous, current) {
  if (!previous || current.total <= previous.total) return null;
  const value = 100 * (1 - (current.idle - previous.idle) / (current.total - previous.total));
  return Math.round(Math.max(0, Math.min(100, value)));
}

function createMonitor() {
  let child,
    timeout,
    deadline,
    previous,
    reading = false,
    values = {};
  function stop() {
    clearTimeout(timeout);
    clearTimeout(deadline);
    if (child) child.kill();
    child = previous = null;
    reading = false;
    values = {};
  }
  function start() {
    const file = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const worker = spawn(file, ["-NoProfile", "-NonInteractive", "-Command", script], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    child = worker;
    const finish = () => {
      if (child === worker) stop();
    };
    worker.on("error", finish);
    worker.stdin.on("error", finish);
    worker.on("exit", finish);
    createInterface({ input: worker.stdout }).on("line", line => {
      if (worker !== child) return;
      clearTimeout(deadline);
      try {
        values = JSON.parse(line);
      } catch {
        values = {};
      }
      reading = false;
    });
  }
  function sample(onBattery) {
    const cpus = os.cpus();
    const current = totals(cpus);
    const load = utilization(previous, current);
    previous = current;
    if (!child) start();
    if (!reading) {
      reading = true;
      deadline = setTimeout(stop, 8000);
      child.stdin.write("\n");
    }
    clearTimeout(timeout);
    timeout = setTimeout(stop, 8000);
    const total = os.totalmem();
    return {
      time: Date.now(),
      cpu: cpus[0]?.model.trim() || "CPU",
      threads: cpus.length,
      onBattery,
      load,
      memory: Math.round(100 * (1 - os.freemem() / total)),
      total,
      frequency: Number.isFinite(values.frequency) && values.frequency > 0 ? values.frequency : null,
      temperature: Number.isFinite(values.temperature) ? values.temperature : null,
      watts: Number.isFinite(values.watts) ? values.watts : null,
    };
  }
  return { sample, stop };
}

module.exports = { createMonitor, totals, utilization };
