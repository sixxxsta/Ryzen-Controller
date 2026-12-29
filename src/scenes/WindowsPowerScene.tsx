import * as React from "react";
import { getTranslation } from "../contexts/LocaleContext";

const labels = {
  title: getTranslation("windows.title", "Windows power plan"),
  maxState: getTranslation(
    "windows.maxState",
    "Maximum processor state in the active plan. These percentages do not indicate CPU usage or power in watts."
  ),
  ac: getTranslation("windows.ac", "Plugged in"),
  dc: getTranslation("windows.dc", "On battery"),
  open: getTranslation("windows.open", "Open power settings"),
  refresh: getTranslation("windows.refresh", "Refresh"),
  readError: getTranslation("windows.readError", "Could not read the active power plan."),
  openError: getTranslation("windows.openError", "Could not open Windows settings."),
};

export default function WindowsPowerScene() {
  const [limits, setLimits] = React.useState<{ ac: number; dc: number } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [openFailed, setOpenFailed] = React.useState(false);

  React.useEffect(() => {
    if (!loading) return;
    let active = true;
    window.ryzenController
      .readProcessorLimits()
      .then(result => {
        if (active) setLimits(result);
      })
      .catch(() => {
        if (active) setLimits(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loading]);

  function openSettings() {
    setOpenFailed(false);
    window.ryzenController.openPowerSettings().catch(() => setOpenFailed(true));
  }

  return (
    <section className="uk-margin-left uk-margin-right">
      <h2 className="uk-h3">{labels.title}</h2>
      <p>{labels.maxState}</p>
      <div aria-live="polite" aria-busy={loading}>
        {limits ? (
          <dl className="uk-flex uk-margin">
            <div className="uk-width-1-2">
              <dt>{labels.ac}</dt>
              <dd className="uk-h3 uk-margin-remove">{limits.ac}%</dd>
            </div>
            <div className="uk-width-1-2">
              <dt>{labels.dc}</dt>
              <dd className="uk-h3 uk-margin-remove">{limits.dc}%</dd>
            </div>
          </dl>
        ) : (
          !loading && <p role="alert">{labels.readError}</p>
        )}
      </div>
      <button className="uk-button uk-button-primary" onClick={openSettings}>
        {labels.open}
      </button>
      <button
        className="uk-button uk-button-default uk-margin-left"
        disabled={loading}
        onClick={() => setLoading(true)}
      >
        {labels.refresh}
      </button>
      {openFailed && <p role="alert">{labels.openError}</p>}
    </section>
  );
}
