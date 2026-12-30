import * as React from "react";
import RyzenControllerAppContext from "../contexts/RyzenControllerAppContext";
import t from "../locales/windows";

export default function WindowsThermal({ preset = false }: { preset?: boolean }) {
  const ctx = React.useContext(RyzenControllerAppContext);
  const option = ctx.currentSettings["--tctl-temp="];
  const [draft, setDraft] = React.useState(85);
  const limit = preset ? option.value : draft;
  const [pending, setPending] = React.useState(true);
  const [unavailable, setUnavailable] = React.useState(false);
  const [original, setOriginal] = React.useState<number | null>(null);
  const [result, setResult] = React.useState<ThermalResult>({});
  const mounted = React.useRef(false);

  React.useEffect(() => {
    mounted.current = true;
    window.ryzenController
      .thermal({ action: "status" })
      .then(status => {
        if (!mounted.current) return;
        setOriginal(status.original ?? null);
        setUnavailable(Boolean(status.error && status.error !== "busy"));
        setResult(status);
        setPending(false);
      })
      .catch(() => {
        if (!mounted.current) return;
        setUnavailable(true);
        setResult({ error: "failed" });
        setPending(false);
      });
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run(request: ThermalRequest) {
    setPending(true);
    try {
      const reading = await window.ryzenController.thermal(request);
      if (!mounted.current) return;
      setResult(reading);
      if (reading.original !== undefined) setOriginal(reading.original);
      if (!preset && request.action === "restore" && reading.limit) setDraft(reading.limit);
    } catch {
      if (mounted.current) setResult({ error: "failed" });
    } finally {
      if (mounted.current) setPending(false);
    }
  }

  const change = (value: number, enabled = true) => {
    if (preset) ctx.updateCurrentSettings({ "--tctl-temp=": { enabled, value } });
    else setDraft(value);
  };
  const invalid = !Number.isInteger(limit) || limit < 60 || limit > 95;
  const disabled = pending || unavailable;
  const needsRead = result.error === "stale" || result.error === "unconfirmed";
  return (
    <section className="rc-card rc-thermal">
      <div className="rc-row">
        <h2>{t.thermalTitle}</h2>
        <strong>{limit} °C</strong>
      </div>
      <input
        aria-label={t.thermalTitle}
        type="range"
        min="60"
        max="95"
        step="1"
        value={limit}
        disabled={pending || (unavailable && !preset)}
        onChange={event => change(Number(event.target.value))}
      />
      <div className="rc-row rc-small">
        <span>60 °C</span>
        {preset && (
          <label>
            <input
              type="checkbox"
              checked={option.enabled}
              disabled={pending}
              onChange={event => change(limit, event.target.checked)}
            />{" "}
            {t.thermalInclude}
          </label>
        )}
        <span>95 °C</span>
      </div>
      <p className="rc-small">{t.thermalHint}</p>
      <div className="rc-actions">
        <button
          className="rc-primary"
          disabled={disabled || invalid || needsRead}
          onClick={() => run({ action: "apply", limit, expected: result.limit })}
        >
          {t.thermalApply} {limit} °C
        </button>
        <button disabled={disabled} onClick={() => run({ action: "read" })}>
          {t.thermalRead}
        </button>
        {original !== null && (
          <button disabled={disabled || needsRead} onClick={() => run({ action: "restore" })}>
            {t.thermalRestore} {original} °C
          </button>
        )}
      </div>
      <div aria-live="polite">
        {pending ? (
          <div className="rc-small">{t.thermalWait}</div>
        ) : (
          <>
            {result.limit !== undefined && (
              <div className="rc-banner">
                {t.thermalLast} {result.limit} °C · {t.temp} {result.temperature} °C
              </div>
            )}
            {(result.error || invalid) && (
              <div className="rc-banner rc-error" role="alert">
                {invalid ? t.thermal_invalid : t["thermal_" + result.error] || t.thermal_failed}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
