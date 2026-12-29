import * as React from "react";
import RyzenControllerAppContext from "../contexts/RyzenControllerAppContext";

type RyzenAdjOptionLabelProps = {
  option: RyzenAdjOptionDefinition;
};

class RyzenAdjOptionLabel extends React.PureComponent<RyzenAdjOptionLabelProps> {
  render() {
    return (
      <RyzenControllerAppContext.Consumer>
        {ryzenControllerAppContext => (
          <div className="uk-grid-small form-label" uk-grid="">
            <div className="uk-width-expend">
              <h2 className="uk-flex uk-flex-middle">
                <label className="uk-pointer">
                  <input
                    className="uk-margin-right uk-checkbox"
                    type="checkbox"
                    checked={ryzenControllerAppContext.currentSettings[this.props.option.ryzenadj_arg].enabled}
                    onChange={this.handleChange(ryzenControllerAppContext)}
                  />
                  {this.props.option.label}
                </label>
                <span
                  uk-icon="info"
                  className="uk-margin-left"
                  uk-tooltip={`title: ${this.props.option.description}`}
                />
              </h2>
            </div>
          </div>
        )}
      </RyzenControllerAppContext.Consumer>
    );
  }

  handleChange(ryzenControllerAppContext: RyzenControllerAppContextType) {
    return (event: React.ChangeEvent<HTMLInputElement>): void => {
      let newCurrentSettings: PartialRyzenAdjOptionListType = {
        [this.props.option.ryzenadj_arg]: {
          enabled: event.target.checked,
          value: ryzenControllerAppContext.currentSettings[this.props.option.ryzenadj_arg].value,
        },
      };
      ryzenControllerAppContext.updateCurrentSettings(newCurrentSettings);
    };
  }
}

export default RyzenAdjOptionLabel;
