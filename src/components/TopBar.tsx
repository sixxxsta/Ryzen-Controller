import * as React from "react";
import logo from "../assets/icon.png";
import Badge from "./Badge";
import LightModeContext from "../contexts/LightModeContext";
import AppVersion from "../contexts/AppVersion";

function TopBar() {
  return (
    <header className="app-header">
      <div
        style={{
          width: "96px",
          height: "96px",
          display: "inline-block",
        }}
      >
        <img src={logo} alt="Ryzen Controller" style={{ padding: "10px" }} />
      </div>
      <Badge
        className="uk-margin-left badge"
        value={AppVersion.semver}
        onClick={openExternal("https://github.com/sixxxsta/Ryzen-Controller")}
        background="#EE0000"
      />
      <LightModeContext.Consumer>
        {mode => (
          <Badge
            className="uk-margin-left badge"
            value={mode.mode === "dark" ? "🌙 Dark" : "☀️ Light"}
            onClick={mode.switch}
            background={mode.mode === "dark" ? "#888888" : "#888888"}
          />
        )}
      </LightModeContext.Consumer>
      <Badge
        className="uk-margin-left badge"
        value="🌐 Language"
        onClick={() => {
          require("uikit")
            .modal(document.getElementById("locale-selector-modal"))
            .show();
        }}
        background="#888888"
      />
    </header>
  );
}

/**
 * This method open the given URL using external browser.
 * @param url The URL to be opened.
 * @return function
 */
function openExternal(url: string) {
  return function openExternalNow() {
    window.ryzenController.openExternal(url).catch(error => console.error("Unable to open external link.", error));
  };
}

export default TopBar;
