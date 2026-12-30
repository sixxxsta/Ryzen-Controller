import AppVersion from "./contexts/AppVersion";
import t from "./locales/windows";
import { currentLocale } from "./contexts/LocaleContext";
const profileKey = AppVersion.string + ".windowsProfiles";
export type Profile = { name: string; policy: CpuPolicy };
export const templates: Profile[] = [
  { name: t.quiet, policy: { ac: { min: 5, max: 85, boost: 0 }, dc: { min: 5, max: 70, boost: 0 } } },
  { name: t.balanced, policy: { ac: { min: 5, max: 100, boost: 1 }, dc: { min: 5, max: 90, boost: 0 } } },
  { name: t.game, policy: { ac: { min: 5, max: 100, boost: 2 }, dc: { min: 5, max: 100, boost: 1 } } },
];

export function readProfiles(): Profile[] {
  const saved = window.ryzenController.settings.get(profileKey);
  return Array.isArray(saved) ? saved : [];
}
export function syncTray(profiles = readProfiles()) {
  window.ryzenController.setTray([...templates, ...profiles], currentLocale === "ru");
}
export function saveProfiles(profiles: Profile[]) {
  window.ryzenController.settings.set(profileKey, profiles);
  syncTray(profiles);
}
