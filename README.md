# Ryzen Controller

[![Windows build](https://github.com/sixxxsta/Ryzen-Controller/actions/workflows/windows.yml/badge.svg)](https://github.com/sixxxsta/Ryzen-Controller/actions/workflows/windows.yml)

Community fork maintained by [sixxxsta](https://github.com/sixxxsta), based on the work of the Ryzen Controller Team. Original history and the CC0 license are preserved.

Windows CPU power policies and performance monitoring with dark and light themes. Windows builds run as the current user and exclude WinRing0 and bundled RyzenAdj drivers.

## Download

1. Open [Windows build](https://github.com/sixxxsta/Ryzen-Controller/actions/workflows/windows.yml).
2. Select the latest successful master run and download **Ryzen-Controller-Windows-x64** under **Artifacts**. Sign in to GitHub to download.
3. Extract the artifact and the enclosed Ryzen-Controller-Windows-x64.zip into a permanent folder.
4. Run Ryzen Controller.exe. Keep all extracted files together.

The artifact includes SHA256SUMS.txt and is retained for 30 days. This is an unsigned Windows x64 application folder. Windows may show a publisher warning.

## Features

- CPU minimum and maximum state and Boost mode for AC and battery.
- Quiet, balanced and gaming templates with Ctrl+1/2/3 previews and saved profiles. Review values and select Apply.
- Original settings saved before the first CPU change to each plan, restoration, write verification and rollback after partial failures.
- Power plan search and grouping by name while preserving GUIDs. Equal names can contain different settings. No automatic deletion.
- JSON import and export of CPU settings. Import fills the editor for review. Full-plan .pow operations can require elevated permissions.
- Session-only game rule checking a process every six seconds. Restores the previous plan on game exit, disabling or normal application exit. Manual changes take precedence. A crash or forced exit can leave the gaming plan active.
- CPU utilization, Windows frequency counter, RAM and one minute of graphs. Sampling pauses while hidden or outside monitoring views.
- Local RyzenAdj preset editing, diagnostics and Russian and English Windows labels.

## Limits and migration

Processor state percentages control Windows policy and do not specify TDP in watts. Direct Windows TDP, GPU clocks, fan control and RyzenAdj temperature limits are unavailable. Use the manufacturer's supported utility for fan control.

Temperature and CPU package power require an existing Libre Hardware Monitor WMI provider exposing matching CPU sensors. The application does not install it. Missing readings are displayed as unavailable. Windows frequency can differ from actual core clocks.

Old installations can still contain WinRing0. This build does not uninstall them or remove scheduled tasks. Keep Defender enabled and leave quarantined files in quarantine. Legacy Windows RyzenAdj paths and automatic preset triggers are ignored. Toggle startup in Settings to replace old autostart registration.

The old online preset service and automatic update queries have been removed. Profiles stay local. Download updates through Actions. Managed PCs may restrict power plan changes.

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
