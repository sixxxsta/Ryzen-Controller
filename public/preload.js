const { contextBridge, ipcRenderer } = require("electron");

const syncRequest = (channel, ...args) => {
  const result = ipcRenderer.sendSync(channel, ...args);
  if (!result || !result.ok) {
    throw new Error(result ? result.error : "The main process did not return a response.");
  }
  return result.value;
};

const toIpcValue = value => {
  const serialized = JSON.stringify(value);
  return typeof serialized === "undefined" ? undefined : JSON.parse(serialized);
};

contextBridge.exposeInMainWorld("ryzenController", {
  platform: syncRequest("app:platform"),
  isWindowVisible: () => syncRequest("app:isWindowVisible"),
  fileExists: filePath => syncRequest("file:exists", filePath),
  settings: {
    get: key => syncRequest("settings:get", key),
    set: (key, value) => syncRequest("settings:set", key, toIpcValue(value)),
  },
  getSystemInfo: () => ipcRenderer.invoke("system:hardware"),
  thermal: request => ipcRenderer.invoke("windows:thermal", toIpcValue(request)),
  power: request => ipcRenderer.invoke("windows:power", toIpcValue(request)),
  game: request => ipcRenderer.invoke("windows:game", toIpcValue(request)),
  onGameChange: callback => {
    const listener = (_event, rule) => callback(rule);
    ipcRenderer.on("windows:gameChanged", listener);
    return () => ipcRenderer.removeListener("windows:gameChanged", listener);
  },
  setTray: (profiles, ru) => ipcRenderer.send("windows:tray", toIpcValue(profiles), ru),
  onProfileChange: callback => {
    const listener = () => callback();
    ipcRenderer.on("windows:profileChanged", listener);
    return () => ipcRenderer.removeListener("windows:profileChanged", listener);
  },
  sample: () => ipcRenderer.invoke("windows:sample"),
  backgroundMonitoring: enabled => ipcRenderer.send("windows:background", enabled),
  stopMonitor: () => ipcRenderer.send("windows:stopMonitor"),
  openPowerSettings: () => ipcRenderer.invoke("windows:powerSettings"),
  executeRyzenAdj: args =>
    ipcRenderer.invoke("ryzenAdj:execute", args).then(result => {
      if (result.error) {
        const error = new Error(result.error);
        error.output = result.output;
        throw error;
      }
      return result.output;
    }),
  setAutoStart: enabled => ipcRenderer.invoke("app:setAutoStart", enabled),
  selectExecutable: () => ipcRenderer.invoke("app:selectExecutable"),
  openExternal: url => ipcRenderer.invoke("app:openExternal", url),
  writeMissingLocaleKey: (locale, id, fallback) => ipcRenderer.invoke("locale:writeMissingKey", locale, id, fallback),
  focusWindow: () => ipcRenderer.invoke("app:focusWindow"),
  onPowerEvent: callback => {
    if (typeof callback !== "function") {
      throw new TypeError("A callback is required.");
    }

    const listener = (_event, powerEvent) => callback(powerEvent);
    ipcRenderer.on("app:powerEvent", listener);
    return () => ipcRenderer.removeListener("app:powerEvent", listener);
  },
});
