// A tray click is an explicit apply. Read the plan at click time and let the power
// manager check it again before writing and handle backups and rollback.
async function applyProfile(power, profile) {
  const { id, policy } = await power.perform({ action: "read" });
  const forSource = source => {
    const { min, max, boost } = profile.policy[source];
    const current = policy[source].boost;
    return { min, max, boost: current === null ? null : boost ?? current };
  };
  return power.perform({ action: "apply", id, expected: policy, policy: { ac: forSource("ac"), dc: forSource("dc") } });
}

function installTray({ tray, Menu, power, window, quit, profiles, ru }) {
  if (!Array.isArray(profiles) || !profiles.length) return;
  const items = profiles
    .filter(p => typeof p?.name === "string" && p.name.trim())
    .map(profile => ({
      label: profile.name.slice(0, 80).replace(/&/g, "&&"),
      async click() {
        let message;
        try {
          const state = await applyProfile(power, profile);
          message = profile.name + " · " + state.plans.find(p => p.active).name;
        } catch (error) {
          message =
            error.message === "rollback"
              ? ru
                ? "Ошибка отката. Проверьте параметры питания Windows."
                : "Rollback failed. Check Windows power settings."
              : ru
              ? "Не удалось применить профиль. Проверьте настройки CPU."
              : "Could not apply profile. Check CPU settings.";
        }
        if (!window.isDestroyed()) window.webContents.send("windows:profileChanged");
        if (!tray.isDestroyed()) tray.displayBalloon({ title: "Ryzen Controller", content: message.slice(0, 200) });
      },
    }));
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: ru ? "Открыть" : "Show app", click: () => window.show() },
      { label: ru ? "Применить профиль CPU" : "Apply CPU profile", submenu: items },
      { type: "separator" },
      { label: ru ? "Выход" : "Quit", click: quit },
    ])
  );
}
module.exports = { applyProfile, installTray };
