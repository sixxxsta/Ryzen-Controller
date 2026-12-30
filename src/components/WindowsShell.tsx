import * as React from "react";
import { Link, useLocation } from "react-router-dom";
import logo from "../assets/icon.png";
import LightModeContext from "../contexts/LightModeContext";
import AppVersion from "../contexts/AppVersion";
import t from "../locales/windows";

import { buildTag, useUpdates, Updates } from "./WindowsUpdates";
import { SampleProvider } from "./WindowsMonitor";
import { syncTray } from "../windowsProfiles";

const paths = {
  status: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  controls: "M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  plans: "M14 2 4 14h7l-1 8 10-13h-7z",
  monitor: "M2 12h5l3-9 4 18 3-9h5",
  diagnostics: "M12 2 4 5v6q0 7 8 11 8-4 8-11V5z M8 12l3 3 5-6",
  presets: "M4 3h16v18l-8-5-8 5z",
  settings: "M3 6h6m4 0h8M3 12h12m4 0h2M3 18h3m4 0h11 M9 4h4v4H9z M15 10h4v4h-4z M6 16h4v4H6z",
  lang: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20M12 2C6 7 6 17 12 22c6-5 6-15 0-20",
  theme: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  refresh: "M20 5v6h-6 M4 19v-6h6 M20 11a8 8 0 0 0-15-3 M4 13a8 8 0 0 0 15 3",
  arrow: "M4 12h16m-6-6 6 6-6 6",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

const pages = [
  ["status", t.overview],
  ["controls", t.control],
  ["plans", t.plans],
  ["monitor", t.monitor],
  ["presets", t.presets],
  ["diagnostics", t.diagnostics],
  ["settings", t.settings],
] as const;
export default function WindowsShell({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    syncTray();
  }, []);
  const { pathname } = useLocation();
  const updates = useUpdates();
  const theme = React.useContext(LightModeContext);
  const page = ["/cpu", "/gpu", "/power"].includes(pathname) ? "presets" : pathname.slice(1) || "status";
  return (
    <div className={"rc-shell rc-" + theme.mode}>
      <aside className="rc-sidebar">
        <div className="rc-brand">
          <img src={logo} alt="Ryzen Controller" />
          <div>
            Ryzen<span>Controller</span>
          </div>
        </div>
        <nav>
          {pages.map(([name, label]) => (
            <Link key={name} to={"/" + name} aria-current={page === name ? "page" : undefined}>
              <Icon name={name} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="rc-tools">
          <button onClick={theme.switch}>
            <Icon name="theme" />
            {theme.mode === "dark" ? t.light : t.dark}
          </button>
          <button
            onClick={() =>
              require("uikit")
                .modal(document.getElementById("locale-selector-modal"))
                .show()
            }
          >
            <Icon name="lang" />
            {t.lang}
          </button>
          {updates.latest && (
            <button onClick={updates.open}>
              {t.viewRelease} · {updates.latest}
            </button>
          )}
          <small>
            Ryzen Controller　v{AppVersion.semver} {buildTag}
          </small>
        </div>
      </aside>
      <main className="rc-main">
        {page === "settings" && <Updates updates={updates} />}
        <SampleProvider>{children}</SampleProvider>
      </main>
    </div>
  );
}
