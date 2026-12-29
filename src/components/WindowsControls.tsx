import * as React from "react";
import t, { boostModes } from "../locales/windows";
import AppVersion from "../contexts/AppVersion";

export type PowerAction = (request: PowerRequest) => void;

function PolicyEditor({
  source,
  value,
  update,
}: {
  source: "ac" | "dc";
  value: Policy;
  update: (next: Policy) => void;
}) {
  return (
    <section className="rc-card rc-editor">
      <h2>{t[source]}</h2>
      {(["min", "max"] as const).map(field => (
        <label key={field}>
          <span className="rc-row">
            {t[field]}
            <strong>{value[field]}%</strong>
          </span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={value[field]}
            aria-label={t[source] + " · " + t[field]}
            onChange={event => {
              const next = event.target.valueAsNumber;
              update(
                field === "min"
                  ? { ...value, min: next, max: Math.max(next, value.max) }
                  : { ...value, max: next, min: Math.min(next, value.min) }
              );
            }}
          />
        </label>
      ))}
      <label>
        {t.boost}
        <select
          value={value.boost ?? ""}
          disabled={value.boost === null}
          aria-label={t[source] + " · " + t.boost}
          onChange={event => update({ ...value, boost: Number(event.target.value) })}
        >
          {value.boost === null && <option value="">{t.na}</option>}
          {boostModes.map((name, i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

const profileKey = AppVersion.string + ".windowsProfiles";
type Profile = { name: string; policy: CpuPolicy };
const templates: Profile[] = [
  { name: t.quiet, policy: { ac: { min: 5, max: 85, boost: 0 }, dc: { min: 5, max: 70, boost: 0 } } },
  { name: t.balanced, policy: { ac: { min: 5, max: 100, boost: 1 }, dc: { min: 5, max: 90, boost: 0 } } },
  { name: t.game, policy: { ac: { min: 5, max: 100, boost: 2 }, dc: { min: 5, max: 100, boost: 1 } } },
];

export function WindowsControls({ state, run, busy }: { state: PowerState; run: PowerAction; busy: boolean }) {
  const { policy, backup, id } = state;
  const [draft, setDraft] = React.useState(state.preview || policy);
  const [name, setName] = React.useState("");
  const [profiles, setProfiles] = React.useState<Profile[]>(
    () => window.ryzenController.settings.get(profileKey) || []
  );
  const dirty = JSON.stringify(draft) !== JSON.stringify(policy);
  const active = state.plans.find(p => p.active);
  const load = React.useCallback(
    (profile: Profile) => {
      const next = (s: "ac" | "dc") => ({
        ...profile.policy[s],
        boost: policy[s].boost === null ? null : profile.policy[s].boost ?? policy[s].boost,
      });
      setDraft({ ac: next("ac"), dc: next("dc") });
    },
    [policy]
  );
  React.useEffect(() => {
    function preview(event: KeyboardEvent) {
      if (!busy && event.ctrlKey && !event.altKey && !event.shiftKey && /^[123]$/.test(event.key)) {
        event.preventDefault();
        load(templates[Number(event.key) - 1]);
      }
    }
    window.addEventListener("keydown", preview);
    return () => window.removeEventListener("keydown", preview);
  }, [busy, load]);
  function save(list: Profile[]) {
    window.ryzenController.settings.set(profileKey, list);
    setProfiles(list);
    setName("");
  }
  return (
    <fieldset className="rc-block" disabled={busy}>
      <div className="rc-row rc-heading">
        <h2>{active?.name}</h2>
        <span className="rc-small">{id.slice(0, 8)}</span>
      </div>
      <p>{t.preview}</p>
      <div className="rc-actions">
        {templates.map(profile => (
          <button key={profile.name} onClick={() => load(profile)}>
            {profile.name}
          </button>
        ))}
        <span className="rc-small">{t.hotkey}</span>
      </div>
      <div className="rc-grid">
        {(["ac", "dc"] as const).map(s => (
          <PolicyEditor key={s} source={s} value={draft[s]} update={v => setDraft({ ...draft, [s]: v })} />
        ))}
      </div>
      <p className="rc-small">{t.note}</p>
      <div className="rc-actions">
        <button
          className="rc-primary"
          disabled={!dirty}
          onClick={() => run({ action: "apply", policy: draft, expected: policy, id })}
        >
          {t.apply}
        </button>
        <button disabled={!dirty} onClick={() => setDraft(policy)}>
          {t.reset}
        </button>
        {backup && <button onClick={() => run({ action: "restore", expected: policy, id })}>{t.restore}</button>}
      </div>
      <section className="rc-card rc-profiles">
        <h2>{t.templates}</h2>
        <div className="rc-actions">
          <input
            type="text"
            aria-label={t.profileName}
            placeholder={t.profileName}
            value={name}
            maxLength={45}
            onChange={event => setName(event.target.value)}
          />
          <button
            disabled={!name.trim() || profiles.some(p => p.name === name.trim())}
            onClick={() => save([...profiles, { name: name.trim(), policy: draft }])}
          >
            {t.save}
          </button>
        </div>
        {profiles.map(profile => (
          <div className="rc-row rc-line" key={profile.name}>
            <button onClick={() => load(profile)}>{profile.name}</button>
            <span className="rc-small">
              {profile.policy.ac.max}% / {profile.policy.dc.max}%
            </span>
            <button
              aria-label={t.remove + " " + profile.name}
              title={t.remove}
              onClick={() => save(profiles.filter(p => p !== profile))}
            >
              ×
            </button>
          </div>
        ))}
      </section>
    </fieldset>
  );
}

function GameForm({ plans, rule }: { plans: PowerPlan[]; rule: GameRule | null }) {
  const [exe, setExe] = React.useState("cs2.exe");
  const [target, setTarget] = React.useState("");
  const [waiting, setWaiting] = React.useState(false);
  const [error, setError] = React.useState(false);
  async function toggle() {
    setWaiting(true);
    setError(false);
    try {
      await window.ryzenController.game(rule ? { action: "stop" } : { action: "start", exe: exe.trim(), target });
    } catch {
      setError(true);
    } finally {
      setWaiting(false);
    }
  }
  return (
    <section className="rc-card rc-profiles">
      <h2>{t.auto}</h2>
      <p>{t.gameNote}</p>
      {rule ? (
        <p>
          {rule.exe} → {plans.find(p => p.id === rule.target)?.name} · {rule.target.slice(0, 8)}
        </p>
      ) : (
        <>
          <div className="rc-actions">
            <input
              type="text"
              aria-label={t.exe}
              placeholder={t.exe}
              value={exe}
              maxLength={105}
              onChange={event => setExe(event.target.value)}
            />
          </div>
          <select aria-label={t.target} value={target} onChange={event => setTarget(event.target.value)}>
            <option value="">{t.target}</option>
            {plans
              .filter(p => !p.active)
              .map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.id.slice(0, 8)}
                </option>
              ))}
          </select>
        </>
      )}
      {error && <p role="alert">{rule ? t.gameFailed : t.gameError}</p>}
      <div className="rc-actions rc-profiles">
        <button disabled={waiting || (!rule && (!exe.trim() || !target))} onClick={toggle}>
          {rule ? t.disable : t.enable}
        </button>
      </div>
    </section>
  );
}

export function PlanManager({
  state,
  run,
  busy,
  previous,
  rule,
}: {
  state: PowerState;
  run: PowerAction;
  busy: boolean;
  previous?: string;
  rule: GameRule | null;
}) {
  const [search, setSearch] = React.useState("");
  const [duplicate, setDuplicate] = React.useState(false);
  const { plans, id } = state;
  const groups = new Map<string, PowerPlan[]>();
  for (const p of plans) {
    const key = p.name.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    const rows = groups.get(key)!;
    if (p.active) rows.unshift(p);
    else rows.push(p);
  }
  const query = search.trim().toLowerCase();
  const matches = Array.from(groups.values())
    .filter(group => !duplicate || group.length > 1)
    .map(group => group.filter(p => (p.name + " " + p.id).toLowerCase().includes(query)))
    .filter(group => group.length)
    .sort((a, b) => Number(b[0].active) - Number(a[0].active));
  const old = plans.find(p => p.id === previous && !p.active);
  function row(p: PowerPlan) {
    return (
      <div key={p.id} className="rc-row rc-line">
        <div>
          <strong>{p.name}</strong>
          <code>{p.id}</code>
        </div>
        <div className="rc-actions">
          {p.active ? (
            <span className="rc-live">{t.active}</span>
          ) : (
            <button onClick={() => run({ action: "activate", target: p.id, id })}>{t.activate}</button>
          )}
          <button onClick={() => run({ action: "export", target: p.id, id })}>{t.export}</button>
        </div>
      </div>
    );
  }
  return (
    <fieldset className="rc-block" disabled={busy}>
      <div className="rc-actions">
        <input
          type="search"
          aria-label={t.search}
          placeholder={t.search}
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
        <button aria-pressed={duplicate} onClick={() => setDuplicate(!duplicate)}>
          {t.same}
        </button>
        <button onClick={() => run({ action: "import", id })}>{t.import}</button>
      </div>
      <p>{t.planNote}</p>
      {old && (
        <div className="rc-actions">
          <button onClick={() => run({ action: "activate", target: old.id, id })}>
            {t.undo} · {old.name} · {old.id.slice(0, 8)}
          </button>
        </div>
      )}
      <div className="rc-card">
        <div className="rc-small">
          {t.count} · {plans.length}
        </div>
        {!matches.length && <p>{t.noPlans}</p>}
        {matches.map(group =>
          group.length === 1 ? (
            row(group[0])
          ) : (
            <details key={group[0].name} open={query ? true : undefined}>
              <summary>
                {group[0].name}　× {group.length}{" "}
                {group[0].active && (
                  <span className="rc-live">
                    {t.active} · {id.slice(0, 8)}
                  </span>
                )}
              </summary>
              {group.map(row)}
            </details>
          )
        )}
      </div>
      <GameForm plans={plans} rule={rule} />
    </fieldset>
  );
}
