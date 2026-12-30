# Ryzen Controller

[![Windows build](https://github.com/sixxxsta/Ryzen-Controller/actions/workflows/windows.yml/badge.svg)](https://github.com/sixxxsta/Ryzen-Controller/actions/workflows/windows.yml)

Community fork maintained by [sixxxsta](https://github.com/sixxxsta), based on the work of the Ryzen Controller Team. Original history and the CC0 license are preserved.

Windows CPU power policies and performance monitoring with dark and light themes. Windows builds run as the current user and exclude WinRing0 and bundled RyzenAdj drivers.

## Download

1. Open [the latest release](https://github.com/sixxxsta/Ryzen-Controller/releases/latest).
2. Download **Ryzen-Controller-Setup-x64.exe** under Assets.
3. Run the installer and choose the installation folder. It installs for your Windows account and creates a desktop shortcut.
4. Launch Ryzen Controller from the shortcut.

The ZIP is also available for manual extraction. Keep all extracted files together when using it.

Releases include SHA256SUMS.txt. Every successful master push or manual master build publishes a new numbered release. Pull requests produce Actions artifacts only. The installer and application are unsigned Windows x64 builds. Windows may show a publisher warning.

## Features

- CPU minimum and maximum state and Boost mode for AC and battery.
- Quiet, balanced and gaming templates with Ctrl+1/2/3 previews and saved profiles. Review values and select Apply.
- Original settings saved before the first CPU change to each plan, restoration, write verification and rollback after partial failures.
- Power plan search and grouping by name while preserving GUIDs. Equal names can contain different settings. No automatic deletion.
- JSON import and export of CPU settings. Import fills the editor for review. Full-plan .pow operations can require elevated permissions.
- Session-only game rule checking a process every six seconds. Restores the previous plan on game exit, disabling or normal application exit. Manual changes take precedence. After a crash, the controller checks its pending switch on the next launch. If the gaming plan is still active, it restores the prior plan once the game has stopped. This applies only to switches made by the game rule.
- Right-click the tray icon to apply a built-in or saved CPU profile immediately to the active Windows plan. This updates both AC and battery policies. Use the CPU editor for a preview or to restore the original settings.
- CPU utilization, Windows frequency counter and RAM. Choose a 1, 5, 15, 30 or 60 minute graph. History stays in memory for up to an hour and clears when the renderer closes or reloads. Background recording is optional and lasts for the session. By default sampling pauses when hidden or outside monitoring views.
- Local RyzenAdj preset editing, diagnostics and Russian and English Windows labels.

## Limits and migration

Processor state percentages control Windows policy and do not specify TDP in watts. Direct Windows TDP, GPU clocks, fan control and RyzenAdj temperature limits are unavailable. Use the manufacturer's supported utility for fan control.

Temperature and CPU package power require an existing Libre Hardware Monitor WMI provider exposing matching CPU sensors. The application does not install it. Missing readings are displayed as unavailable. Windows frequency can differ from actual core clocks.

Old installations can still contain WinRing0. This build does not uninstall them or remove scheduled tasks. Keep Defender enabled and leave quarantined files in quarantine. Legacy Windows RyzenAdj paths and automatic preset triggers are ignored. Toggle startup in Settings to replace old autostart registration.

Profiles stay local. Settings can check GitHub Releases manually or automatically at startup if enabled. Published Windows builds compare the build number and retry number. Local builds show the latest published build. Download and installation are manual. Managed PCs may restrict power plan changes.

## Development

Use Node.js 24 and Yarn 1.22.22 through Corepack.

```powershell
corepack enable
yarn install --frozen-lockfile
yarn typecheck
yarn test:ci
yarn start
```

Build with yarn dist:win. Output is in dist/win-unpacked. Packaging checks the application archive, driver exclusions and execution level. Actions runs these checks before uploading the ZIP.

Linux retains RyzenAdj support and local presets. Install RyzenAdj separately, configure its executable path in Settings and build with yarn dist:linux. The current workflow tests Windows only.

See [CONTRIBUTING.md](CONTRIBUTING.md) and [LICENSE.md](LICENSE.md).
