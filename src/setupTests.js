// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import "@testing-library/jest-dom/extend-expect";

window.ryzenController = {
  platform: "linux",
  isDev: true,
  getAppPath: () => "",
  isWindowVisible: () => true,
  fileExists: () => true,
  settings: {
    get: () => undefined,
    set: () => undefined,
    delete: () => undefined,
  },
  getSystemInfo: () =>
    Promise.resolve({
      cpu: false,
      graphics: false,
      mem: false,
      memLayout: false,
      system: false,
      bios: false,
      signature: false,
      permissiveSignature: false,
    }),
  executeRyzenAdj: () => Promise.resolve(""),
  setAutoStart: () => Promise.resolve(true),
  selectExecutable: () => Promise.resolve(null),
  openExternal: () => Promise.resolve(),
  writeMissingLocaleKey: () => Promise.resolve(true),
  focusWindow: () => Promise.resolve(),
  onPowerEvent: () => () => undefined,
};
