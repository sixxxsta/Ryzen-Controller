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
  readProcessorLimits: () => Promise.resolve({ ac: 100, dc: 95 }),
  openPowerSettings: () => Promise.resolve(),
  executeRyzenAdj: () => Promise.resolve(""),
  setAutoStart: () => Promise.resolve(true),
  selectExecutable: () => Promise.resolve(null),
  openExternal: () => Promise.resolve(),
  writeMissingLocaleKey: () => Promise.resolve(true),
  focusWindow: () => Promise.resolve(),
  onPowerEvent: () => () => undefined,
};
