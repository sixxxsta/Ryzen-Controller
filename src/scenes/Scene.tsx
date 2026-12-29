import * as React from "react";
import { Route, Switch, Redirect, NavLink } from "react-router-dom";
import RyzenControllerAppContext, {
  defaultRyzenControllerAppContext,
  defaultPreset,
  persistentSave,
  getSettingDefinition,
  executeRyzenAdjUsingPreset,
  appContextSettingsKey,
} from "../contexts/RyzenControllerAppContext";
import RyzenAdjScene from "../scenes/RyzenAdjScene";
import PresetsScene from "../scenes/PresetsScene";
import SettingsScene from "../scenes/SettingsScene";
import NotificationContext from "../contexts/NotificationContext";
import { getTranslation } from "../contexts/LocaleContext";
import StatusScene from "./StatusScene";
import t from "../locales/windows";
import WindowsPowerScene from "./WindowsPowerScene";
const electronSettings = window.ryzenController.settings;

const settingsSaveSuccessText = getTranslation(
  "notification.settingsSaveSuccess",
  "Settings has been saved successfully"
);

class Scene extends React.Component<{}, RyzenControllerAppContextType> {
  state: RyzenControllerAppContextType = {
    ...defaultRyzenControllerAppContext,
    updateLatestSettings: this.updateLatestSettings.bind(this),
    updateCurrentSettings: this.updateCurrentSettings.bind(this),
    addPreset: this.addPreset.bind(this),
    removePreset: this.removePreset.bind(this),
    updateSettings: this.updateSettings.bind(this),
  };

  componentDidMount() {
    // Saved Windows settings may contain an executable path and automatic triggers.
    if (window.ryzenController.platform === "win32") return;
    let settings = electronSettings.get(`${appContextSettingsKey}.settings`);
    if (!settings) {
      settings = defaultRyzenControllerAppContext.settings;
    }
    let newSettingsPromises: Array<Promise<string | boolean>> = [];

    for (const key in settings) {
      if (settings.hasOwnProperty(key)) {
        // @ts-ignore
        const arg: RyzenControllerSettingsNames = key;
        const settingValue = settings[arg];
        const settingDef = getSettingDefinition(arg);
        if (settingDef && typeof settingValue !== "undefined") {
          newSettingsPromises.push(settingDef.apply(settingValue));
        }

        if (arg === "onRCStart" && settingValue !== false && settingValue !== "") {
          executeRyzenAdjUsingPreset(settingValue);
        }
      }
    }

    if (newSettingsPromises.length > 0) {
      Promise.all(newSettingsPromises).catch((error: string) => {
        NotificationContext.error(error);
      });
    }

    this.unsubscribePowerEvents = window.ryzenController.onPowerEvent(powerEvent => {
      if (powerEvent === "unlock-screen") {
        const presetName = electronSettings.get(`${appContextSettingsKey}.settings.onSessionResume`);
        if (presetName) executeRyzenAdjUsingPreset(presetName);
      }
    });
  }

  private unsubscribePowerEvents?: () => void;

  componentWillUnmount() {
    if (this.unsubscribePowerEvents) this.unsubscribePowerEvents();
  }

  componentDidUpdate(_prevProps: {}, prev: RyzenControllerAppContextType) {
    // Slider changes are drafts. Persist only the fields included in the saved context.
    if (
      prev.latestSettings !== this.state.latestSettings ||
      prev.presets !== this.state.presets ||
      prev.settings !== this.state.settings
    ) {
      persistentSave(this.state);
    }
  }

  updateLatestSettings() {
    const newLatestSettings: RyzenAdjOptionListType = {
      ...defaultPreset,
      ...this.state.currentSettings,
    };
    this.setState({
      latestSettings: newLatestSettings,
    });
  }

  updateCurrentSettings(list: PartialRyzenAdjOptionListType) {
    const newCurrentSettings: RyzenAdjOptionListType = {
      ...defaultPreset,
      ...this.state.currentSettings,
      ...list,
    };
    this.setState({
      currentSettings: newCurrentSettings,
    });
  }

  addPreset(name: string, preset: PartialRyzenAdjOptionListType) {
    const newPreset = {
      [name]: {
        ...defaultPreset,
        ...preset,
      },
    };

    this.setState({
      presets: {
        ...this.state.presets,
        ...newPreset,
      },
    });
  }

  removePreset(name: keyof RyzenAdjOptionListNamedType) {
    const presets = { ...this.state.presets };
    delete presets[name];
    this.setState({ presets });
  }

  updateSettings(settings: Partial<RyzenControllerSettings>) {
    let newSettingsPromises: Array<Promise<string | boolean>> = [];

    for (const key in settings) {
      if (settings.hasOwnProperty(key)) {
        // @ts-ignore
        const arg: RyzenControllerSettingsNames = key;
        const newSettingValue = settings[arg];
        const settingDef = getSettingDefinition(arg);
        if (settingDef && typeof newSettingValue !== "undefined") {
          newSettingsPromises.push(settingDef.apply(newSettingValue));
        }
      }
    }

    if (newSettingsPromises.length > 0) {
      Promise.all(newSettingsPromises)
        .then(results => {
          NotificationContext.success(settingsSaveSuccessText, "settings_applied");
          this.setState(prev => ({ settings: { ...prev.settings, ...settings } }));
        })
        .catch((error: string) => {
          NotificationContext.error(error);
        });
    }
  }

  render() {
    const windows = window.ryzenController.platform === "win32";
    return (
      <RyzenControllerAppContext.Provider value={this.state}>
        {windows && (
          <Route exact path={["/cpu", "/gpu", "/power", "/presets"]}>
            <div className="rc-preset-nav">
              <h1>{t.saved}</h1>
              <p>{t.presetNotice}</p>
              <NavLink to="/presets">{t.presets}</NavLink>
              <NavLink to="/cpu">CPU</NavLink>
              <NavLink to="/gpu">GPU</NavLink>
              <NavLink to="/power">VRM</NavLink>
            </div>
          </Route>
        )}
        <Switch>
          <Redirect exact from="/" to={windows ? "/status" : "/cpu"} />
          <Route exact path="/cpu" render={() => <RyzenAdjScene filter="cpu" />} />
          <Route exact path="/gpu" render={() => <RyzenAdjScene filter="gpu" />} />
          <Route exact path="/power" render={() => <RyzenAdjScene filter="power" />} />
          <Route exact path={windows ? ["/status", "/controls", "/plans", "/monitor", "/diagnostics"] : "/status"}>
            {windows ? <WindowsPowerScene /> : <StatusScene />}
          </Route>
          <Route exact path="/presets">
            <PresetsScene />
          </Route>
          <Route exact path="/settings">
            <SettingsScene />
          </Route>
        </Switch>
      </RyzenControllerAppContext.Provider>
    );
  }
}

export default Scene;
