const Splashscreen = require("@trodi/electron-splashscreen");

const electron = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");
const fs = require("fs");
const os = require("os");
const { execFile } = require("child_process");
const isDev = require("electron-is-dev");
const electronSettings = require("electron-settings");
const upgrader = require('./upgrader.js');

const app = electron.app;
const Tray = electron.Tray;
const Menu = electron.Menu;
const { dialog, ipcMain, powerMonitor, shell } = electron;
const app_version_as_string = app.getVersion().replace(/\./g, "_") + (isDev ? "-dev" : "");
const appContextSettingsKey = `${app_version_as_string}.appContext`;
const appUrl = isDev
  ? "http://localhost:3000"
  : pathToFileURL(path.join(__dirname, "../build/index.html")).toString();

let mainWindow;
let tray;

const isAllowedAppUrl = value => {
  try {
    const target = new URL(value);
    const expected = new URL(appUrl);
    if (isDev) {
      return target.origin === expected.origin;
    }
    return target.protocol === "file:" && target.pathname === expected.pathname;
  } catch (error) {
    return false;
  }
};

const isTrustedRenderer = event =>
  !!mainWindow &&
  event.sender === mainWindow.webContents &&
  event.senderFrame === mainWindow.webContents.mainFrame &&
  isAllowedAppUrl(event.senderFrame.url);

const isValidSettingsKey = key => typeof key === "string" && key.length <= 256 && key.startsWith(`${app_version_as_string}.`);

const setSyncResponse = (event, callback) => {
  try {
    event.returnValue = { ok: true, value: callback() };
  } catch (error) {
    event.returnValue = { ok: false, error: error.message };
  }
};

const registerIpcHandlers = () => {
  ipcMain.on("app:platform", event =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      return os.platform();
    })
  );
  ipcMain.on("app:isDev", event =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      return isDev;
    })
  );
  ipcMain.on("app:getPath", event =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      return app.getAppPath();
    })
  );
  ipcMain.on("app:isWindowVisible", event =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      return !!mainWindow && mainWindow.isVisible() && !mainWindow.isMinimized();
    })
  );
  ipcMain.on("file:exists", (event, filePath) =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      if (typeof filePath !== "string") throw new TypeError("A file path is required.");
      return fs.existsSync(filePath);
    })
  );
  ipcMain.on("settings:get", (event, key) =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      if (!isValidSettingsKey(key)) throw new TypeError("Invalid setting key.");
      return electronSettings.get(key);
    })
  );
  ipcMain.on("settings:set", (event, key, value) =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      if (!isValidSettingsKey(key)) throw new TypeError("Invalid setting key.");
      electronSettings.set(key, value);
      return true;
    })
  );
  ipcMain.on("settings:delete", (event, key) =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      if (!isValidSettingsKey(key)) throw new TypeError("Invalid setting key.");
      electronSettings.delete(key);
      return true;
    })
  );

  ipcMain.handle("system:getAllData", event => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    return require("systeminformation").getAllData();
  });
  ipcMain.handle("ryzenAdj:execute", (event, args) => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (
      !Array.isArray(args) ||
      args.length === 0 ||
      args.length > 64 ||
      args.some(arg => typeof arg !== "string" || arg.length > 256 || arg.indexOf("\0") !== -1)
    ) {
      throw new TypeError("Invalid RyzenAdj arguments.");
    }

    const configuredPath = electronSettings.get(`${appContextSettingsKey}.settings.ryzenAdjPath`);
    const executablePath =
      configuredPath || path.join(app.getAppPath(), isDev ? "public" : "build", "bin", "ryzenadj.exe");
    return new Promise(resolve => {
      execFile(executablePath, args, { windowsHide: true }, (error, stdout, stderr) => {
        resolve({
          error: error ? error.message : null,
          output: stdout || stderr || "",
        });
      });
    });
  });
  ipcMain.handle("app:setAutoStart", async (event, enabled) => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (typeof enabled !== "boolean") throw new TypeError("A boolean autostart value is required.");

    const AutoLaunch = require("auto-launch");
    const autoLaunch = new AutoLaunch({ name: "Ryzen Controller" });
    if (os.platform() === "linux") {
      if (await autoLaunch.isEnabled()) await autoLaunch.disable();
      if (enabled) await autoLaunch.enable();
      return true;
    }
    if (os.platform() === "win32") {
      if (await autoLaunch.isEnabled()) await autoLaunch.disable();
      const autostartVBS = path.join(
        path.dirname(app.getAppPath()),
        "app.asar.unpacked",
        "build",
        "bin",
        "Ryzen Controller Autostart.vbs"
      );
      app.setLoginItemSettings({ openAtLogin: enabled, path: autostartVBS });
      return true;
    }
    throw new Error(`Autostart is not supported on ${os.platform()}.`);
  });
  ipcMain.handle("app:selectExecutable", async (event, label) => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (typeof label !== "string" || label.length > 128) throw new TypeError("Invalid executable filter label.");
    const filters =
      os.platform() === "linux"
        ? []
        : [
            {
              name: label,
              extensions: ["exe"],
            },
          ];
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile"],
      filters,
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  });
  ipcMain.handle("app:openExternal", async (event, value) => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (typeof value !== "string") throw new TypeError("A URL is required.");
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("Only HTTP and HTTPS links can be opened externally.");
    }
    await shell.openExternal(url.toString());
  });
  ipcMain.handle("app:focusWindow", event => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (!mainWindow) return;
    mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  ipcMain.handle("locale:writeMissingKey", (event, locale, id, fallback) => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (!isDev) return false;
    if (!["en", "es", "fr", "ch", "de", "tr", "ru", "ua", "ko"].includes(locale)) {
      throw new TypeError("Unsupported locale.");
    }
    if (typeof id !== "string" || id.length > 256) throw new TypeError("Invalid translation key.");
    if (fallback !== undefined && typeof fallback !== "string") {
      throw new TypeError("Invalid translation fallback.");
    }
    const localePath = path.join(app.getAppPath(), "src", "locales", `${locale}.json`);
    const translations = JSON.parse(fs.readFileSync(localePath, "utf8"));
    if (!Object.prototype.hasOwnProperty.call(translations, id)) {
      translations[id] = locale === "en" && fallback ? fallback : "";
      fs.writeFileSync(localePath, JSON.stringify(translations, null, 2));
    }
    return true;
  });
};

const currentSettings = () => {
  const localStorage = electronSettings.get(`${app_version_as_string}.appContext.settings`);
  if (localStorage) {
    return localStorage;
  }
  return false;
};

const createWindow = () => {
  upgrader();

  let appIcon = "";
  let trayIcon = "";
  if (os.platform() === "win32") {
    appIcon = __dirname + "/icons/app.ico";
  } else {
    appIcon = __dirname + "/icons/256x256.png";
  }
  if (os.platform() === "win32") {
    trayIcon = __dirname + "/icons/tray.ico";
  } else {
    trayIcon = __dirname + "/icons/128x128.png";
  }

  const mainWindowOpt = {
    width: 900,
    height: 680,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
    icon: appIcon,
    show: false,
    transparent: true,
  };

  let showOnStart = true;
  if (currentSettings()) {
    if (currentSettings().minimizeOnLaunch === true) {
      showOnStart = false;
    }
  }
  const splashTimeOut = 5000;
  if (showOnStart) {
    mainWindow = Splashscreen.initSplashScreen({
      windowOpts: mainWindowOpt,
      templateUrl: path.join(__dirname, "..", isDev ? "public" : "build", "splash.html"),
      delay: 0,
      minVisible: splashTimeOut,
      splashScreenOpts: {
        height: 900,
        width: 900,
        transparent: true,
      },
    });
  } else {
    mainWindow = new electron.BrowserWindow(mainWindowOpt);
    mainWindow.hide();
  }

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadURL(appUrl);
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedAppUrl(url)) event.preventDefault();
  });
  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (!isAllowedAppUrl(url)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  var contextMenu = Menu.buildFromTemplate([
    {
      label: "Show App",
      click: function() {
        mainWindow.show();
      },
    },
    {
      label: "Quit",
      click: function() {
        app.isQuiting = true;
        app.quit();
      },
    },
  ]);

  tray = new Tray(trayIcon);
  tray.setContextMenu(contextMenu);
  tray.setIgnoreDoubleClickEvents(true);
  tray.on("click", function() {
    mainWindow.show();
  });

  mainWindow.on("minimize", function(event) {
    if (currentSettings()) {
      if (currentSettings().minimizeToTray) {
        event.preventDefault();
        // Weird behavior on linux where the "minimize" event is triggered when re-opening the app from tray icon.
        setTimeout(() => {
          mainWindow.show();
          mainWindow.hide();
        }, 100);
      }
    }
  });

  mainWindow.on("closed", () => (mainWindow = null));
};

let isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) {
  app.quit();
}

app.on("second-instance", () => {
  mainWindow.show();
  mainWindow.focus();
});

app.on("ready", () => {
  registerIpcHandlers();
  ["unlock-screen", "on-ac", "on-battery"].forEach(powerEvent => {
    powerMonitor.on(powerEvent, () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("app:powerEvent", powerEvent);
      }
    });
  });
  setTimeout(createWindow, 400);
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (mainWindow === null) {
    createWindow();
  }
});
