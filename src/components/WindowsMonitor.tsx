import * as React from "react";
import t from "../locales/windows";
import { useLocation } from "react-router-dom";

type Metric = "load" | "temperature" | "watts" | "frequency" | "memory";
const labels = { load: t.cpu, temperature: t.temp, watts: t.watts, frequency: t.freq, memory: t.ram };
const units = { load: "%", frequency: "GHz", temperature: "°C", watts: "W", memory: "%" };

const intervals = [1, 5, 15, 30, 60];
export function recordSample(history: MonitorSample[], sample: MonitorSample) {
  const cutoff = sample.time - 3600000;
  const start = history.findIndex(s => s.time >= cutoff);
  const last = history[history.length - 1];
  if (!last || start < 0 || last.time > sample.time) return [sample];
  return [...history.slice(Math.max(start, history.length - 2400)), sample];
}
function useSamples(enabled: boolean) {
  const [minutes, setMinutes] = React.useState(5);
  const [background, setBackground] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  React.useEffect(() => {
    if (!background || paused) return;
    window.ryzenController.backgroundMonitoring(true);
    return () => window.ryzenController.backgroundMonitoring(false);
  }, [background, paused]);
  const [history, setHistory] = React.useState<MonitorSample[]>([]);

  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if ((!enabled && !background) || paused) return;
    let timer: ReturnType<typeof setTimeout>;
    let generation = 0;
    async function poll(token: number) {
      let delay = 2000;
      try {
        const sample = await window.ryzenController.sample();
        if (token !== generation) return;
        delay = sample.onBattery ? 3000 : 1500;
        setHistory(prev => recordSample(prev, sample));
        setFailed(false);
      } catch {
        if (token === generation) setFailed(true);
      }
      if (token === generation) timer = setTimeout(() => poll(token), delay);
    }
    function stop() {
      generation++;
      clearTimeout(timer);
      window.ryzenController.stopMonitor();
    }
    function visibility() {
      if (document.hidden && !background) stop();
      else poll(++generation);
    }
    visibility();
    if (!background) document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      stop();
    };
  }, [enabled, paused, background]);
  return {
    history,
    minutes,
    setMinutes,
    background,
    setBackground,
    latest: history[history.length - 1],
    paused,
    failed,
    toggle: () => setPaused(!paused),
    reset: () => setHistory([]),
  };
}

const SampleContext = React.createContext<ReturnType<typeof useSamples> | null>(null);
export function SampleProvider({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const samples = useSamples(["/status", "/monitor", "/diagnostics"].includes(pathname));
  return <SampleContext.Provider value={samples}>{children}</SampleContext.Provider>;
}
export function useMonitor() {
  const value = React.useContext(SampleContext);
  if (!value) throw new Error("Missing SampleProvider");
  return value;
}

function Chart({ history, metric, seconds }: { history: MonitorSample[]; metric: Metric; seconds: number }) {
  const end = history[history.length - 1]?.time;
  const max = metric === "load" || metric === "memory" ? 100 : Math.max(1, ...history.map(p => p[metric] || 0)) * 1.15;
  const lines: string[][] = [];
  let previous = 0;
  for (const point of history) {
    const value = point[metric];
    if (value === null) {
      previous = 0;
      continue;
    }
    if (!lines.length || point.time - previous > 5000) lines.push([]);
    const x = 597 - ((end - point.time) * 594) / (seconds * 1000);
    lines[lines.length - 1].push(x + "," + (120 - (116 * value) / max));
    previous = point.time;
  }
  return (
    <div className="rc-chart">
      <svg viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={"area-" + metric} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".33" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
          </linearGradient>
        </defs>
        {lines.map((points, i) => {
          const last = points[points.length - 1].split(",");
          return (
            <g key={i}>
              <polygon
                points={points[0].split(",")[0] + ",120 " + points.join(" ") + " " + last[0] + ",120"}
                fill={"url(#area-" + metric + ")"}
              />
              <polyline
                points={points.join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
              <circle cx={last[0]} cy={last[1]} r="3" fill="currentColor" />
            </g>
          );
        })}
      </svg>
      {!lines.length && <span>{metric === "load" ? t.start : t.na}</span>}
    </div>
  );
}

export function MetricCard({
  samples,
  metric,
  chart = false,
  minutes = 1,
}: {
  samples: ReturnType<typeof useSamples>;
  metric: Metric;
  chart?: boolean;
  minutes?: number;
}) {
  const { latest } = samples;
  const history = chart && latest ? samples.history.filter(s => latest.time - s.time <= minutes * 60000) : [];
  const value = latest?.[metric];
  const seconds = latest && history.length ? Math.max(5, Math.ceil((latest.time - history[0].time) / 1000)) : 5;
  const format = (n: number) => (metric === "frequency" ? (n / 1000).toFixed(2) : String(Math.round(n * 10) / 10));
  return (
    <section className={"rc-card rc-metric rc-" + metric}>
      <div className="rc-row">
        <h3>{labels[metric]}</h3>
        {metric === "load" && !samples.paused && !samples.failed && latest && <span className="rc-live">{t.live}</span>}
      </div>
      <div className="rc-number">
        {value == null ? "—" : format(value)}
        <small>{units[metric]}</small>
      </div>
      {chart ? (
        <>
          <Chart history={history} metric={metric} seconds={seconds} />
          <div className="rc-row rc-small">
            <span>−{seconds < 120 ? seconds + " " + t.sec : Math.round(seconds / 6) / 10 + " " + t.minutes}</span>
            <span>{samples.paused ? t.latest : t.now}</span>
          </div>
        </>
      ) : metric === "memory" && latest ? (
        <>
          <progress value={latest.memory} max="100" />
          <div className="rc-small">
            {((latest.total * latest.memory) / 100 / 2 ** 30).toFixed(1)} / {(latest.total / 2 ** 30).toFixed(1)} GiB
          </div>
        </>
      ) : (
        value == null && <span className="rc-small">{t.na}</span>
      )}
    </section>
  );
}

export function MonitorPage({ samples }: { samples: ReturnType<typeof useSamples> }) {
  return (
    <>
      <div className="rc-actions">
        <select
          aria-label={t.period}
          value={samples.minutes}
          onChange={event => samples.setMinutes(Number(event.target.value))}
        >
          {intervals.map(n => (
            <option key={n} value={n}>
              {n} {t.minutes}
            </option>
          ))}
        </select>
        <button aria-pressed={samples.background} onClick={() => samples.setBackground(!samples.background)}>
          {t.background} · {samples.background ? t.on : t.off}
        </button>
        <button onClick={samples.toggle}>{samples.paused ? t.resume : t.pause}</button>
        <button onClick={samples.reset}>{t.resetHistory}</button>
      </div>
      <div className="rc-grid">
        {(["load", "memory", "frequency", "temperature", "watts"] as const).map(metric => (
          <MetricCard key={metric} samples={samples} metric={metric} chart minutes={samples.minutes} />
        ))}
        <div className="rc-card rc-help">
          <p>{t.freqNote}</p>
          <p>{t.sensorNote}</p>
        </div>
      </div>
    </>
  );
}
