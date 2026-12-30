// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import "@testing-library/jest-dom/extend-expect";

window.ryzenController = {
  platform: "linux",
  isWindowVisible: () => true,
  fileExists: () => true,
  settings: {
    get: () => undefined,
    set: () => undefined,
  },
  getSystemInfo: () =>
    Promise.resolve({
      cpu: false,
      graphics: false,
      mem: false,
      system: false,
      bios: false,
    }),
  thermal: () => Promise.resolve({ original: null }),
  power: () =>
    Promise.resolve({
      result: {
        id: "test",
        plans: [{ id: "test", active: true, name: "Balanced" }],
        policy: { ac: { min: 5, max: 100, boost: 2 }, dc: { min: 5, max: 95, boost: 0 } },
        backup: null,
      },
    }),
  setTray: () => undefined,
  onProfileChange: () => () => undefined,
  sample: () =>
    Promise.resolve({
      cpu: "AMD Ryzen",
      threads: 12,
      time: Date.now(),
      load: 31,
      memory: 42,
      total: 16000000000,
      onBattery: false,
      frequency: 3300,
      watts: null,
      temperature: null,
    }),
  game: () => Promise.resolve(null),
  onGameChange: () => () => undefined,
  backgroundMonitoring: () => undefined,
  stopMonitor: () => undefined,
  openPowerSettings: () => Promise.resolve(),
  executeRyzenAdj: () => Promise.resolve(""),
  setAutoStart: () => Promise.resolve(true),
  selectExecutable: () => Promise.resolve(null),
  openExternal: () => Promise.resolve(),
  writeMissingLocaleKey: () => Promise.resolve(true),
  focusWindow: () => Promise.resolve(),
  onPowerEvent: () => () => undefined,
};
