import { currentLocale } from "../contexts/LocaleContext";
import translations from "./LocaleTranslations";
import english from "./en.json";

type Key = keyof typeof english;
type Messages = Record<string, string>;
const messages = {} as Messages;
for (const key of Object.keys(english) as Key[]) {
  if (key.startsWith("windows.")) {
    messages[key.slice(8) as keyof Messages] = translations[currentLocale][key] || english[key];
  }
}

export const boostModes = [
  messages.off,
  messages.on,
  messages.aggressive,
  messages.efficient,
  messages.efficientAgg,
  messages.guaranteed,
  messages.efficientGuaranteed,
];
export default messages;
