import * as React from "react";
import RyzenControllerAppContext from "../contexts/RyzenControllerAppContext";
import PresetListEmpty from "../components/PresetListEmpty";
import PresetLine from "../components/PresetLine";
import SceneTitle from "../components/SceneTitle";
import PresetAutoApplyCards from "../components/PresetAutoApplyCards";
import { getTranslation } from "../contexts/LocaleContext";

const localPresetTitleText = getTranslation("PresetsScene.localPresetTitle", "Local Presets");
const autoApplyTitleText = getTranslation("PresetsScene.autoApplyTitle", "Auto apply preset");

export default function PresetsScene() {
  const { presets } = React.useContext(RyzenControllerAppContext);
  const names = Object.keys(presets);
  if (!names.length) return <PresetListEmpty />;

  return (
    <>
      <SceneTitle title={localPresetTitleText} />
      <ul className="uk-margin uk-list uk-list-large uk-list-striped">
        {names.map(name => (
          <PresetLine key={name} presetName={name} preset={presets[name]} />
        ))}
      </ul>
      {window.ryzenController.platform === "linux" && (
        <>
          <SceneTitle title={autoApplyTitleText} />
          <PresetAutoApplyCards />
        </>
      )}
    </>
  );
}
