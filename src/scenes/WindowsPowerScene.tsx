import * as React from "react";
import { Link, useLocation, useHistory } from "react-router-dom";
import WindowsThermal from "../components/WindowsThermal";
import { Icon } from "../components/WindowsShell";
import { PlanManager, WindowsControls } from "../components/WindowsControls";
import { MetricCard, MonitorPage, useMonitor } from "../components/WindowsMonitor";
import t, { boostModes } from "../locales/windows";

const titles: Record<string, string> = {
  "/status": t.overview,
  "/plans": t.plans,
  "/controls": t.control,
  "/monitor": t.monitor,
  "/diagnostics": t.diagnostics,
};
const success = { apply: t.done, restore: t.restored, activate: t.activated, export: t.exported, import: t.imported };
const errors: Record<string, string> = {
  privilege: t.privilege,
  gameBusy: t.gameBusy,
  invalid: t.invalid,
  stale: t.stale,
  busy: t.busy,
  read: t.read,
  write: t.write,
  rollback: t.rollback,
  backup: t.backup,
};
const bridge = window.ryzenController;
type Event = { time: string; message: string; failed: boolean };
const events: Event[] = [];

function Summary({ state }: { state: PowerState }) {
  const active = state.plans.find(p => p.active);
  return (
    <section className="rc-card rc-summary">
      <div className="rc-row">
        <div>
          <h3>{t.status}</h3>
          <h2>{active?.name}</h2>
        </div>
        <Link to="/plans">
          {t.plans} <Icon name="arrow" />
        </Link>
      </div>
      <div className="rc-policy">
        {(["ac", "dc"] as const).map(s => {
          const { max, min, boost } = state.policy[s];
          return (
            <div key={s}>
              <div className="rc-row">
                <strong>{t[s]}</strong>
                <b>{max}%</b>
              </div>
              <div className="rc-small">
                {t.min} {min}%　·　Boost {boost === null ? "—" : boostModes[boost]}
              </div>
            </div>
          );
        })}
      </div>
      <Link className="rc-primary" to="/controls">
        {t.edit} <Icon name="arrow" />
      </Link>
    </section>
  );
}

export default function WindowsPowerScene() {
  const { pathname } = useLocation();
  const history = useHistory();
  const [state, setState] = React.useState<PowerState>();
  const [rule, setRule] = React.useState<GameRule | null>(null);
  const [previous, setPrevious] = React.useState<string>();
  const [busy, setBusy] = React.useState(true);
  const [notice, setNotice] = React.useState<Event>();
  const mounted = React.useRef(true);
  const sequence = React.useRef(0);
  const samples = useMonitor();
  const { latest } = samples;
  const report = React.useCallback((message: string, failed = false) => {
    const event = { message, failed, time: new Date().toLocaleTimeString() };
    events.unshift(event);
    if (events.length > 30) events.pop();
    if (mounted.current) setNotice(event);
  }, []);
  const run = React.useCallback(
    async (request: PowerRequest) => {
      const token = ++sequence.current;
      setBusy(true);
      setNotice(undefined);
      try {
        const { result, error } = await bridge.power(request);
        if (token !== sequence.current) return;
        if (error) {
          report(errors[error] || (request.action === "read" ? t.read : t.failed), true);
        } else if (result && mounted.current) {
          setState(result);
          if (request.action === "activate") setPrevious(request.id);
          if (result.preview) {
            history.push("/controls");
            report(t.importPreview);
          } else if (result.cpuExported) report(t.exportCpu);
          else if (request.action !== "read") report(success[request.action]);
        }
      } catch {
        report(request.action === "read" ? t.read : t.failed, true);
      } finally {
        if (mounted.current && token === sequence.current) setBusy(false);
      }
    },
    [report, history]
  );

  React.useEffect(() => {
    mounted.current = true;
    run({ action: "read" });
    bridge
      .game({ action: "status" })
      .then(value => {
        if (mounted.current) setRule(value);
      })
      .catch(() => report(t.gameFailed, true));
    const stopTray = bridge.onProfileChange(() => run({ action: "read" }));
    const unsubscribe = bridge.onGameChange(value => {
      setRule(value);
      const message = value ? (value.error ? t.gameFailed : value.previous ? t.running : t.watching) : t.gameStopped;
      events.unshift({ message, time: new Date().toLocaleTimeString(), failed: !!value?.error });
      if (events.length > 30) events.pop();
      run({ action: "read" });
    });
    return () => {
      mounted.current = false;
      stopTray();
      unsubscribe();
    };
  }, [run, report]);

  return (
    <div className="rc-dashboard">
      <header className="rc-row">
        <h1>{titles[pathname]}</h1>
        <div className="rc-actions">
          {latest && (pathname === "/status" || pathname === "/monitor") && (
            <span className="rc-source">
              <Icon name="plans" />
              {latest.onBattery ? t.dc : t.ac}
            </span>
          )}
          <button disabled={busy} onClick={() => run({ action: "read" })}>
            <Icon name="refresh" />
            {t.refresh}
          </button>
        </div>
      </header>
      {rule && (
        <Link className="rc-rule" to="/plans">
          {rule.exe} · {rule.error ? t.gameFailed : rule.previous ? t.running : t.watching}
        </Link>
      )}
      {notice && (
        <div role={notice.failed ? "alert" : "status"} className={"rc-banner" + (notice.failed ? " rc-error" : "")}>
          {notice.message}
        </div>
      )}
      {busy && <p role="status">{state ? t.saving : t.loading}</p>}
      {samples.failed && <p role="alert">{t.monitorError}</p>}
      {pathname === "/status" && (
        <>
          <div className="rc-heading rc-row">
            <h2>{latest?.cpu || "CPU"}</h2>
            {latest && (
              <span className="rc-small">
                {latest.threads} {t.threads}
              </span>
            )}
          </div>
          <div className="rc-overview">
            <MetricCard samples={samples} metric="load" chart />
            <MetricCard samples={samples} metric="frequency" />
            <MetricCard samples={samples} metric="memory" />
          </div>
          {state && <Summary state={state} />}
        </>
      )}
      {pathname === "/controls" && <WindowsThermal />}
      {state && pathname === "/controls" && (
        <WindowsControls key={state.id + JSON.stringify(state.policy)} state={state} busy={busy} run={run} />
      )}
      {state && pathname === "/plans" && (
        <PlanManager state={state} busy={busy} run={run} previous={previous} rule={rule} />
      )}
      {pathname === "/monitor" && <MonitorPage samples={samples} />}
      {pathname === "/diagnostics" && (
        <>
          <section className="rc-card">
            <h2>{t.system}</h2>
            <div className="rc-row rc-line">
              <span>Windows PowerCfg</span>
              <strong>{state ? t.available : t.na}</strong>
            </div>
            <div className="rc-row rc-line">
              <span>{t.temp}</span>
              <strong>{latest?.temperature == null ? t.na : latest.temperature + " °C"}</strong>
            </div>
            <div className="rc-row rc-line">
              <span>{t.watts}</span>
              <strong>{latest?.watts == null ? t.na : latest.watts + " W"}</strong>
            </div>
            <p>{t.sensorNote}</p>
            <p>{t.drivers}</p>
          </section>
          <section className="rc-card rc-profiles">
            <h2>{t.log}</h2>
            {!events.length && <p>{t.noEvents}</p>}
            {events.map((event, i) => (
              <div className="rc-row rc-line" key={i}>
                <span>{event.message}</span>
                <time>{event.time}</time>
              </div>
            ))}
          </section>
        </>
      )}
      {pathname !== "/monitor" && (
        <footer className="rc-row">
          <button onClick={() => bridge.openPowerSettings().catch(() => report(t.openError, true))}>{t.open} ↗</button>
          {pathname === "/status" && (
            <Link to="/monitor">
              {t.monitor} <Icon name="arrow" />
            </Link>
          )}
        </footer>
      )}
    </div>
  );
}
