import * as React from "react";
import WindowsShell from "./components/WindowsShell";
import TopBar from "./components/TopBar";
import SceneSelector from "./components/SceneSelector";
import Scene from "./scenes/Scene";
import { HashRouter as Router } from "react-router-dom";
import { SysInfoProvider } from "./contexts/SysInfoContext";
import LightModeContext, { lightModeSettingsKey } from "./contexts/LightModeContext";
import { checkNewVersion } from "./contexts/RyzenControllerAppContext";
import LocaleContext, { currentLocale, localeSettingsKey } from "./contexts/LocaleContext";
import LocaleSelectorModal from "./components/LocaleSelectorModal";
const electronSettings = window.ryzenController.settings;

type AppState = {
  lightMode: {
    mode: "light" | "dark";
    switch(): void;
  };
  locale: {
    is: AvailableLanguages;
    change(to: AvailableLanguages): void;
  };
};

class App extends React.Component<{}, AppState> {
  state = {
    lightMode: {
      mode: this.getLatestLightMode(),
      switch: this.switchLightMode.bind(this),
    },
    locale: {
      is: currentLocale,
      change: this.changeLocale.bind(this),
    },
  };

  switchLightMode(): void {
    let lightMode = this.state.lightMode.mode;
    lightMode = lightMode === "light" ? "dark" : "light";
    electronSettings.set(lightModeSettingsKey, lightMode);
    this.setState({
      lightMode: {
        mode: lightMode,
        switch: this.switchLightMode.bind(this),
      },
    });
  }

  changeLocale(to: AvailableLanguages): void {
    electronSettings.set(localeSettingsKey, to);
    window.location.reload();
  }

  getLatestLightMode(): "light" | "dark" {
    return (
      electronSettings.get(lightModeSettingsKey) || (window.ryzenController.platform === "win32" ? "dark" : "light")
    );
  }

  componentDidMount() {
    checkNewVersion();
  }

  render() {
    const scene = (
      <SysInfoProvider>
        <Scene />
      </SysInfoProvider>
    );
    const classes =
      this.state.lightMode.mode === "light" ? "uk-dark uk-background-default" : "uk-light uk-background-secondary";
    const body = window.document.getElementsByTagName("body").item(0);
    if (body) {
      body.className = classes;
    }

    return (
      <div className={classes}>
        <LocaleContext.Provider value={this.state.locale}>
          <LightModeContext.Provider value={this.state.lightMode}>
            <Router>
              {window.ryzenController.platform === "win32" ? (
                <WindowsShell>{scene}</WindowsShell>
              ) : (
                <>
                  <div className="uk-card uk-margin-bottom">
                    <TopBar />
                    <SceneSelector />
                  </div>
                  {scene}
                </>
              )}
            </Router>
          </LightModeContext.Provider>
          <LocaleSelectorModal />
        </LocaleContext.Provider>
      </div>
    );
  }
}

export default App;
