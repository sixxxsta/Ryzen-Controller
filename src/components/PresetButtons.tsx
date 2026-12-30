import * as React from "react";
import { Link } from "react-router-dom";
import NotificationContext from "../contexts/NotificationContext";
import RyzenControllerAppContext, { executeRyzenAdjUsingPreset } from "../contexts/RyzenControllerAppContext";
import { getTranslation, variablesInTranslation } from "../contexts/LocaleContext";

const applyBtnText = getTranslation("presetButtons.apply", "Apply");
const deleteBtnText = getTranslation("presetButtons.delete", "Delete");
const loadBtnText = getTranslation("presetButtons.load", "Load");
const loadedPresetText = getTranslation("presetButtons.loadedPreset", "Preset {preset} has been loaded.");
const confirmDeletionText = getTranslation("presetButtons.confirmDeletion", 'Are you sure to delete "{preset}"?');
const applyPresetTooltip = getTranslation(
  "presetButtons.applyPresetTooltip",
  "The preset will be loaded in RyzenAdj's tabs and applied."
);
const loadPresetTooltip = getTranslation(
  "presetButtons.loadPresetTooltip",
  "The preset will be loaded in RyzenAdj's tabs but not applied."
);
type PresetButtonsProps = {
  presetName: string;
  preset: RyzenAdjOptionListType;
};

class PresetButtons extends React.Component<PresetButtonsProps, {}> {
  render() {
    return (
      <RyzenControllerAppContext.Consumer>
        {(ryzenControllerAppContext: RyzenControllerAppContextType) => (
          <div className="uk-flex uk-flex-right uk-flex-middle uk-height-1-1 uk-flex-wrap">
            <div className="uk-button-group uk-margin-right">
              {window.ryzenController.platform !== "win32" && (
                <button
                  className="uk-button uk-button-small uk-button-primary"
                  uk-tooltip={`title: ${applyPresetTooltip}`}
                  onClick={this.applyPreset(ryzenControllerAppContext)}
                >
                  {applyBtnText}
                </button>
              )}
              <button
                className="uk-button uk-button-small uk-button-danger"
                onClick={this.removePreset(ryzenControllerAppContext)}
              >
                {deleteBtnText}
              </button>
            </div>
            <div className="uk-button-group uk-margin-right">
              {window.ryzenController.platform === "win32" ? (
                <Link
                  to="/cpu"
                  className="uk-button uk-button-small uk-button-default"
                  onClick={this.loadPreset(ryzenControllerAppContext)}
                >
                  {loadBtnText}
                </Link>
              ) : (
                <button
                  className="uk-button uk-button-small uk-button-default"
                  uk-tooltip={`title: ${loadPresetTooltip}`}
                  onClick={this.loadPreset(ryzenControllerAppContext)}
                >
                  {loadBtnText}
                </button>
              )}
            </div>
          </div>
        )}
      </RyzenControllerAppContext.Consumer>
    );
  }

  applyPreset(
    ryzenControllerAppContext: RyzenControllerAppContextType
  ): ((event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void) | undefined {
    return () => {
      ryzenControllerAppContext.updateCurrentSettings(this.props.preset);
      executeRyzenAdjUsingPreset(this.props.presetName);
    };
  }

  loadPreset(ryzenControllerAppContext: RyzenControllerAppContextType): () => void {
    return () => {
      ryzenControllerAppContext.updateCurrentSettings(this.props.preset);
      const loadedPresetTextVariable = variablesInTranslation(loadedPresetText, {
        preset: this.props.presetName,
      });
      NotificationContext.talk(loadedPresetTextVariable);
    };
  }

  removePreset(
    ryzenControllerAppContext: RyzenControllerAppContextType
  ): (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void {
    return () => {
      const confirmDeletionTextVariable = variablesInTranslation(confirmDeletionText, {
        preset: this.props.presetName,
      });
      require("uikit")
        .modal.confirm(confirmDeletionTextVariable)
        .then(() => {
          ryzenControllerAppContext.removePreset(this.props.presetName);
        })
        .catch(() => {});
    };
  }
}

export default PresetButtons;
