import * as React from "react";
import t from "../locales/windows";
import AppVersion from "../contexts/AppVersion";

const repository = "sixxxsta/Ryzen-Controller";
const key = AppVersion.string + ".checkReleases";
export const buildTag = process.env.REACT_APP_BUILD_TAG || "";
const pattern = /^build-(\d+)-(\d+)$/;
export function newerRelease(installed: string, latest: string) {
  const local = pattern.exec(installed),
    remote = pattern.exec(latest);
  if (!remote) throw new Error("Unrecognized release");
  if (!local) return null;
  return (
    Number(remote[1]) > Number(local[1]) ||
    (Number(remote[1]) === Number(local[1]) && Number(remote[2]) > Number(local[2]))
  );
}

export function useUpdates() {
  const [auto, setAuto] = React.useState(() => window.ryzenController.settings.get(key) === true);
  const [latest, setLatest] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const request = React.useRef<AbortController>();
  const check = React.useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    setBusy(true);
    setStatus(t.checking);
    try {
      const response = await fetch("https://api.github.com/repos/" + repository + "/releases/latest", {
        signal: controller.signal,
        credentials: "omit",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Release check failed");
      const data = await response.json();
      const remote = data.tag_name;
      if (
        typeof remote !== "string" ||
        !data.assets?.some((a: { name: string }) => a.name === "Ryzen-Controller-Setup-x64.exe")
      )
        throw new Error("No installer");
      const newer = newerRelease(buildTag, remote);
      if (request.current !== controller) return;
      setLatest(newer === false ? "" : remote);
      setStatus(newer === null ? t.lastBuild : newer ? t.updateAvailable : t.upToDate);
    } catch {
      if (request.current === controller) setStatus(t.checkFailed);
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = undefined;
        setBusy(false);
      }
    }
  }, []);
  React.useEffect(() => {
    if (auto) check();
    return () => {
      request.current?.abort();
      request.current = undefined;
      setBusy(false);
    };
  }, [check, auto]);
  function toggle() {
    window.ryzenController.settings.set(key, !auto);
    setAuto(!auto);
    setStatus("");
  }
  function open() {
    if (pattern.test(latest))
      window.ryzenController
        .openExternal("https://github.com/" + repository + "/releases/tag/" + latest)
        .catch(() => setStatus(t.openError));
  }
  return { auto, toggle, latest, check, open, status, busy };
}
export function Updates({ updates: u }: { updates: ReturnType<typeof useUpdates> }) {
  return (
    <div className="rc-dashboard">
      <section className="rc-card">
        <h2>{t.updates}</h2>
        <div className="rc-actions">
          <button onClick={u.check} disabled={u.busy}>
            {t.checkNow}
          </button>
          {u.latest && (
            <button className="rc-primary" onClick={u.open}>
              {t.viewRelease} · {u.latest}
            </button>
          )}
          <span role="status">{u.status}</span>
        </div>
        <label>
          <input type="checkbox" checked={u.auto} onChange={u.toggle} /> {t.autoCheck}
        </label>
      </section>
    </div>
  );
}
