const Splashscreen = require("@trodi/electron-splashscreen");

const electron = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");
const fs = require("fs");
const os = require("os");
const { execFile } = require("child_process");
const isDev = require("electron-is-dev");
const electronSettings = require("electron-settings");
const upgrader = require("./upgrader.js");

const app = electron.app;
const Tray = electron.Tray;
const Menu = electron.Menu;
const { dialog, ipcMain, powerMonitor, shell } = electron;
const app_version_as_string = app.getVersion().replace(/\./g, "_") + (isDev ? "-dev" : "");
const appContextSettingsKey = `${app_version_as_string}.appContext`;
const appUrl = isDev ? "http://localhost:3000" : pathToFileURL(path.join(__dirname, "../build/index.html")).toString();

let mainWindow;
let tray;

const isAllowedAppUrl = value => {
  try {
    const target = new URL(value);
    const expected = new URL(appUrl);
    if (isDev) {
      return target.origin === expected.origin;
    }
    return target.protocol === "file:" && target.host === expected.host && target.pathname === expected.pathname;
  } catch (error) {
    return false;
  }
};

const isTrustedRenderer = event =>
  !!mainWindow &&
  event.sender === mainWindow.webContents &&
  event.senderFrame === mainWindow.webContents.mainFrame &&
  isAllowedAppUrl(event.senderFrame.url);

const isValidSettingsKey = key =>
  typeof key === "string" && key.length <= 256 && key.startsWith(`${app_version_as_string}.`);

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
  ipcMain.on("app:isWindowVisible", event =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      return !!mainWindow && mainWindow.isVisible() && !mainWindow.isMinimized();
    })
  );
  ipcMain.on("file:exists", (event, filePath) =>
    setSyncResponse(event, () => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      if (process.platform !== "linux") throw new Error("Unavailable.");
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

  ipcMain.handle("system:hardware", async event => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    if (process.platform === "win32") {
      try {
        return await require("./windowsHardware").readWindowsHardware();
      } catch (error) {
        throw new Error("Windows CIM hardware query failed.");
      }
    }
    const si = require("systeminformation");
    const [system, bios, cpu, graphics, mem] = await Promise.all([
      si.system(),
      si.bios(),
      si.cpu(),
      si.graphics(),
      si.mem(),
    ]);
    return { system, bios, cpu, graphics, mem };
  });
  ipcMain.handle("ryzenAdj:execute", (event, args) => {
    if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
    // This must also block custom paths saved by earlier Windows releases.
    if (process.platform !== "linux") throw new Error("RyzenAdj is unavailable on this platform.");
    if (
      !Array.isArray(args) ||
      args.length === 0 ||
      args.length > 64 ||
      args.some(arg => typeof arg !== "string" || arg.length > 256 || arg.indexOf("\0") !== -1)
    ) {
      throw new TypeError("Invalid RyzenAdj arguments.");
    }

    const configuredPath = electronSettings.get(`${appContextSettingsKey}.settings.ryzenAdjPath`);
    if (!configuredPath) throw new Error("Select the RyzenAdj executable in Settings.");
    return new Promise(resolve => {
      execFile(configuredPath, args, { windowsHide: true }, (error, stdout, stderr) => {
        resolve({
          error: error ? error.message : null,
          output: stdout || stderr || "",
        });
      });
    });
  });
  if (process.platform === "win32") {
    require("./windowsThermal").registerThermal({ app, ipcMain, store: electronSettings, isTrustedRenderer });
    const power = require("./windowsPower").createPowerManager(electronSettings);
    const monitor = require("./windowsMonitor").createMonitor();
    const game = require("./windowsGame").createGameRule(
      power,
      state => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("windows:gameChanged", state);
      },
      undefined,
      electronSettings
    );
    const recovery = game.recover();
    ipcMain.on("windows:tray", (event, profiles, ru) => {
      if (!isTrustedRenderer(event) || !tray) return;
      require("./windowsTray").installTray({
        tray,
        Menu,
        power,
        window: mainWindow,
        profiles,
        ru,
        quit: () => app.quit(),
      });
    });
    let quitting = false;
    app.on("before-quit", event => {
      monitor.stop();
      if (quitting || !game.status()) return;
      event.preventDefault();
      quitting = true;
      game
        .stop()
        .catch(() => {
          dialog.showErrorBox(
            "Ryzen Controller",
            "Could not restore the previous power plan. Check Windows power settings."
          );
        })
        .finally(() => app.quit());
    });
    ipcMain.handle("windows:game", async (event, request) => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      await recovery;
      if (request?.action === "status") return game.status();
      if (request?.action === "start") return game.start(request);
      if (request?.action === "stop") return game.stop();
      throw new Error("Invalid game rule.");
    });
    ipcMain.handle("windows:sample", event => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      return monitor.sample(powerMonitor.isOnBatteryPower());
    });
    ipcMain.on("windows:background", (event, enabled) => {
      if (isTrustedRenderer(event)) event.sender.setBackgroundThrottling(enabled !== true);
    });
    ipcMain.on("windows:stopMonitor", event => {
      if (isTrustedRenderer(event)) monitor.stop();
    });
    const chooseFile = async (exporting, id) => {
      const filters = [
        { name: "Ryzen Controller CPU", extensions: ["json"] },
        { name: "Windows Power Plan", extensions: ["pow"] },
      ];
      if (exporting) {
        const result = await dialog.showSaveDialog(mainWindow, { filters, defaultPath: id });
        return result.canceled ? null : result.filePath;
      }
      const result = await dialog.showOpenDialog(mainWindow, { filters, properties: ["openFile"] });
      return result.canceled ? null : result.filePaths[0];
    };
    ipcMain.handle("windows:power", async (event, request) => {
      if (!isTrustedRenderer(event)) throw new Error("Untrusted IPC sender.");
      try {
        await recovery;
        if (game.status() && request?.action === "activate") return { error: "gameBusy" };
        return { result: await power.perform(request, chooseFile) };
      } catch (error) {
        const known = ["privilege", "stale", "invalid", "busy", "read", "write", "rollback", "backup"];
        return { error: known.includes(error.message) ? error.message : "failed" };
      }
    });
  }
  ipcMain.handle("windows:powerSettings", event => {
    if (!isTrustedRenderer(event) || process.platform !== "win32") throw new Error("Unavailable.");
    return shell.openExternal("ms-settings:powersleep");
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
      app.setLoginItemSettings({ openAtLogin: enabled });
      return true;
    }
    throw new Error(`Autostart is not supported on ${os.platform()}.`);
  });
  ipcMain.handle("app:selectExecutable", async event => {
    if (!isTrustedRenderer(event) || process.platform !== "linux") throw new Error("Unavailable.");
    const result = await dialog.showOpenDialog(mainWindow, { properties: ["openFile"] });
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

const currentSettings = () => electronSettings.get(`${appContextSettingsKey}.settings`);

const createWindow = () => {
  upgrader();

  const windows = process.platform === "win32";
  const appIcon = path.join(__dirname, "icons", windows ? "app.ico" : "256x256.png");
  const trayIcon = path.join(__dirname, "icons", windows ? "tray.ico" : "128x128.png");

  const mainWindowOpt = {
    width: windows ? 1140 : 900,
    height: windows ? 770 : 680,
    minWidth: 760,
    minHeight: 560,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
    icon: appIcon,
    show: false,
    transparent: !windows,
    backgroundColor: windows ? "#111416" : "#00000000",
  };

  const showOnLaunch = !currentSettings()?.minimizeOnLaunch;
  if (!windows && showOnLaunch) {
    mainWindow = Splashscreen.initSplashScreen({
      windowOpts: mainWindowOpt,
      templateUrl: path.join(__dirname, "..", isDev ? "public" : "build", "splash.html"),
      delay: 0,
      minVisible: 0,
      splashScreenOpts: {
        height: 900,
        width: 900,
        transparent: true,
      },
    });
  } else {
    mainWindowOpt.webPreferences.paintWhenInitiallyHidden = showOnLaunch;
    mainWindow = new electron.BrowserWindow(mainWindowOpt);
    if (showOnLaunch) mainWindow.once("ready-to-show", () => mainWindow?.show());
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
    if (!currentSettings()?.minimizeToTray) return;
    event.preventDefault();
    // Linux needs a short delay before hiding a minimized window.
    const window = mainWindow;
    setTimeout(() => {
      if (window.isDestroyed()) return;
      window.show();
      window.hide();
    }, 100);
  });

  mainWindow.on("closed", () => (mainWindow = null));
};

let isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) {
  app.quit();
}

app.on("second-instance", () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

app.on("ready", () => {
  registerIpcHandlers();
  if (process.platform === "linux") {
    powerMonitor.on("unlock-screen", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("app:powerEvent", "unlock-screen");
      }
    });
  }
  createWindow();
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
