# Ryzen controller

*_I'm looking for maintainers and reviewers, if you know Electron/React and have some spare times, please open an issue or ping `@storm1er#0376` or `@JamesCJ#2020` on [discord](https://discord.gg/M3hVqnT4pQ)._*

On Linux, Ryzen Controller uses a separately installed [RyzenAdj](https://github.com/FlyGoat/RyzenAdj). On Windows it manages processor power policies through [Windows PowerCfg](https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/powercfg-command-line-options) and monitors performance without installing kernel drivers. Direct TDP, GPU clock and temperature limit changes through RyzenAdj are unavailable.

- [What's this?](#whats-this)
- [Installation](#installation)
  - [Windows](#windows)
  - [Debian like](#debian-like)
  - [Redhat like](#redhat-like)
- [Troubleshoot, Q&A](#troubleshoot-qa)
- [Development](#development)
  - [Pre-requisite](#pre-requisite)
  - [Dev install](#dev-install)
  - [Building binaries and installers](#building-binaries-and-installers)
    - [Using Windows](#using-windows)
    - [Using Linux](#using-linux)

## Disclaimers & Cautions

- If you intend to use Ryzen Controller in a video/text post online (e.g. YouTube, Reddit) you must credit the Ryzen Controller team by linking to the Ryzen Controller website! We ask this so that viewers/readers can download the software from a trusted source and so the developers get the proper recognition for their work.
- Ryzen Controller Team is not liable for any damages that my occur from using Ryzen Controller or RyzenADJ, Please use at your own risk!
- If you wish to join us developing Ryzen Controller, please join the community [discord server](https://discord.gg/bFSP5C7Awf) and ping either  `@storm1er#0376` or `@TSGames#4130`.

## What's this?

- It's a little Ryzen Master for laptops.
- Works best on 2xxx and 3xxx Ryzen series (4xxx series is experimental)

## Installation

### Windows

Use a build of this branch. Older installers may still contain WinRing0. [Microsoft documents the WinRing0 vulnerability](https://support.microsoft.com/en-us/windows/security/threat-malware-protection/microsoft-defender-antivirus-alert-vulnerabledriver-winnt-winring0). Leave quarantined copies in quarantine and keep Defender enabled. Uninstall older copies of Ryzen Controller through Windows Settings. Building the project does not remove existing installations or scheduled tasks.

The app runs as the current user. Some managed PCs restrict changes to power plans. Use **Refresh** after an external change.

- **Overview** reports CPU utilization, memory usage and the Windows frequency counter. This counter may differ from actual core clocks.
- **CPU controls** edits minimum and maximum processor state and [Boost mode](https://learn.microsoft.com/windows-hardware/customize/power-settings/options-for-perf-state-engine-perfboostmode) separately for AC and battery. Selecting a built-in profile (Ctrl+1, Ctrl+2 or Ctrl+3) or loading a saved profile only fills the editor. Review both columns before selecting **Apply changes**. Lowering the maximum below the minimum also lowers the minimum, and vice versa. Percentages describe Windows settings, not wattage.
- The first change saves the original CPU settings locally for that plan. **Restore original** writes them back. Changes are checked after writing. If a partial write fails, the app attempts rollback and reports any recovery failure.
- **Power plans** groups identical names and displays GUIDs. Matching names do not guarantee identical settings. **Export** saves a JSON copy of both CPU policies. Importing JSON previews them in the CPU editor for the active plan. The optional Windows .pow format covers the entire plan and can require elevated permissions. Importing a .pow adds a separate plan which you can activate manually. The app does not delete plans.
- **Game rule** watches one executable name at six-second intervals only after you enable it for the current session. Choose a different existing power plan. The previous plan is restored when the game exits, you disable the rule or the controller exits normally. A manual switch during the game takes precedence. A crash or forced exit may leave the game plan active.
- **Monitoring** keeps up to one minute of history in memory. Sampling pauses when the window is hidden or the monitoring view is inactive. Temperature and package power appear only if a running Libre Hardware Monitor WMI provider exposes matching CPU sensors. Missing readings are shown as unavailable.
- **Diagnostics** lists sensor availability and recent actions. Use the laptop manufacturer's utility for fan control.

The Windows build omits the legacy RyzenAdj binaries and service. It ignores saved executable paths and automatic preset triggers. You can still load, edit and save presets. If you previously used the old autostart script, toggle automatic startup in Settings to register the new executable.

### Debian like

- Go to [RyzenAdj](https://github.com/FlyGoat/RyzenAdj) repo.
- Download and build as explained in [Build requirements](https://github.com/FlyGoat/RyzenAdj#build-requirements).
- Go to Ryzen Controller's [release page](https://gitlab.com/ryzen-controller-team/ryzen-controller/-/releases)
- Download the latest `ryzen-controller_X.X.X_ARCH.deb` file.
- `sudo dpkg -i ryzen-controller_X.X.X_ARCH.deb`
- Launch with `sudo ryzencontroller`
- Set the path to your freshly builded `ryzenadj` binary into the "settings" tab.
- Enjoy!

### Redhat like

- Go to [RyzenAdj](https://github.com/FlyGoat/RyzenAdj) repo.
- Download and build as explained in [Build requirements](https://github.com/FlyGoat/RyzenAdj#build-requirements).
- Go to Ryzen Controller's [release page](https://gitlab.com/ryzen-controller-team/ryzen-controller/-/releases)
- Download the latest `ryzen-controller-X.X.X.ARCH.rpm` file.
- `sudo rpm -u ryzen-controller-X.X.X.ARCH.rpm`
- Launch with `sudo ryzencontroller`
- Set the path to your freshly builded `ryzenadj` binary into the "settings" tab.
- Enjoy!

## Troubleshoot, Q&A

> I'm getting an error when installing ryzen controller on linux

_You may need to install `smartmontools` & `lm-sensors` packages to allow Ryzen Controller to work well._
```bash
# Install the app
sudo dpkg -i ryzen-controller_x.x.x_amd64.deb
# If you get error about missing dependencies
sudo apt-get -f install
# To ensure correct temperature and others sys-info
sudo apt-get -y smartmontools lm-sensors
```

> Why yarn?

_See https://github.com/electron-userland/electron-builder/issues/1147#issuecomment-276284477_



## Development

**THIS PART IS ONLY FOR DEVELOPMENT PURPOSE, IF YOU JUST WANT TO USE RYZEN CONTROLLER, SEE THE [INSTALLATION](#installation) PART.**

### Pre-requisite

- Node.js 22.12.0 or newer.
- About building dependencies:
  - No dependencies for windows installer
  - See [electron-installer-debian requirements](https://github.com/electron-userland/electron-installer-debian#requirements)
  - See [electron-installer-redhat requirements](https://github.com/electron-userland/electron-installer-redhat#requirements)

### Dev install

Use Node.js 22.12.0 or newer.

```bash
cd project
yarn install --frozen-lockfile # Please commit any change in yarn.lock/package.json in separated merge request
yarn start # You may want to look at "start:*" scripts in package.json
```

### Building binaries and installers

#### Using Windows

From the repository root with dependencies installed, run the following in PowerShell.

```powershell
yarn build
yarn dist-unpack:electron
```

Run `dist\win-unpacked\Ryzen Controller.exe`. To create the installer, run `yarn dist-pack-win` after building. The build rejects legacy assets in `public/bin` and native binaries in `public`.

#### Using Linux

```bash
cd project
yarn docker # may not be needed, depends on your machine
yarn clean # You may want to look at "clean:*" scripts in package.json
yarn dist-pack-linux # You may want to look at "dist-pack:*" scripts in package.json
```
