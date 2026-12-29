const { execFile } = require("child_process");
const path = require("path");
const { promisify } = require("util");

// For this single setting powercfg prints min, max, increment, AC and DC.
// Match only the values, since labels use the Windows console language.
function parseProcessorLimits(output) {
  const values = output.match(/0x[0-9a-f]{8}\b/gi) || [];
  const [min, max, step, ac, dc] = values.map(Number);
  if (values.length !== 5 || min !== 0 || max !== 100 || step !== 1 || ac > max || dc > max) {
    throw new Error("Unexpected powercfg output for PROCTHROTTLEMAX.");
  }
  return { ac, dc };
}

async function readProcessorLimits() {
  const { stdout } = await promisify(execFile)(
    path.join(process.env.SystemRoot, "System32", "powercfg.exe"),
    ["/query", "SCHEME_CURRENT", "SUB_PROCESSOR", "PROCTHROTTLEMAX"],
    { windowsHide: true, timeout: 5000 }
  );
  return parseProcessorLimits(stdout);
}

module.exports = { readProcessorLimits, parseProcessorLimits };
