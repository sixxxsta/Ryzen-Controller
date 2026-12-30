import * as React from "react";
import SysInfoCards from "../components/SysInfoCards";
import SceneTitle from "../components/SceneTitle";
import SettingsList from "../components/SettingsList";
import { getTranslation } from "../contexts/LocaleContext";

const settingsTitleText = getTranslation("SettingsScene.settingsTitle", "Settings");
const sysInfoTitleText = getTranslation("SettingsScene.sysInfoTitle", "System Info");

class SettingsScene extends React.PureComponent<{}, {}> {
  render() {
    return (
      <React.Fragment>
        <SceneTitle title={settingsTitleText} />
        <SettingsList />
        <SceneTitle title={sysInfoTitleText} className="uk-margin-remove-bottom" />
        <SysInfoCards />
      </React.Fragment>
    );
  }
}

export default SettingsScene;
