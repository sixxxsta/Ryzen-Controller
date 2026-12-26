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
  isDev: syncRequest("app:isDev"),
  getAppPath: () => syncRequest("app:getPath"),
  isWindowVisible: () => syncRequest("app:isWindowVisible"),
  fileExists: filePath => syncRequest("file:exists", filePath),
  settings: {
    get: key => syncRequest("settings:get", key),
    set: (key, value) => syncRequest("settings:set", key, toIpcValue(value)),
    delete: key => syncRequest("settings:delete", key),
  },
  getSystemInfo: () => ipcRenderer.invoke("system:getAllData"),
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
  selectExecutable: label => ipcRenderer.invoke("app:selectExecutable", label),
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
