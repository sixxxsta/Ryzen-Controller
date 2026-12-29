import { createContext } from "react";
import LocaleTranslations from "../locales/LocaleTranslations";
import AppVersion from "./AppVersion";

const localeSettingsKey = `${AppVersion.string}.locale`;

// Changing languages reloads the renderer. Avoid synchronous IPC for every label.
const savedLocale = window.ryzenController.settings.get(localeSettingsKey);
export const currentLocale: AvailableLanguages =
  typeof savedLocale === "string" && Object.prototype.hasOwnProperty.call(LocaleTranslations, savedLocale)
    ? (savedLocale as AvailableLanguages)
    : window.ryzenController.platform === "win32" && navigator.language.toLowerCase().startsWith("ru")
    ? "ru"
    : "en";

const LocaleContext = createContext({
  is: "en",
  change: (to: AvailableLanguages): void => {},
});

LocaleContext.displayName = "LocaleContext";

/**
 * Will add the key to the current locale file.
 *
 * @param id The message id
 * @param currentLocale The current locale
 * @param fallback The fallback message for the given message id
 */
function addKeyToLocale(_id: string, _currentLocale: string, _fallback: string | undefined): void {
  setTimeout(() => {
    window.ryzenController
      .writeMissingLocaleKey(_currentLocale, _id, _fallback)
      .then(written => {
        if (written) {
          console.log(`Written key ${_id} to locale ${_currentLocale}.`);
        }
      })
      .catch(error => console.error("Unable to write missing locale key.", error));
  }, 1000);
}

/**
 * Will replace the variables in translated sentences.
 *
 * @param sentence The return value of getTranslation() below.
 * @param variables The variables to be replaced.
 */
function variablesInTranslation(sentence: string, variables: Record<string, string>): string {
  for (const variable in variables) {
    if (variables.hasOwnProperty(variable)) {
      const value = variables[variable];
      sentence = sentence.replace(new RegExp(`{${variable}}`, "g"), value);
    }
  }
  return sentence;
}

/**
 * Will return the translated message.
 *
 * Exemple:
 *   - Given the message id "test" which give "Hello {firstname}!" as translation
 *   - Usage would be getTranslation("test", {firstname: "Bob"})
 *   - Would return "Hello Bob!"
 *
 * Warning:
 *   - For "en" locale, fallback prevail over locales/en.json
 *   - Using dev, id are added in the current locale
 *   - Using dev and "en" locale, en.json will be updated with fallback content
 *
 * @param id The message id
 * @param fallback The fallback message for the given message id
 * @param variables Variables to replace in the sentence
 */
function getTranslation(id: string, fallback?: string, variables?: Record<string, string>): string {
  let sentence: string | undefined = LocaleTranslations[currentLocale][id];

  if (!sentence && sentence !== "") {
    console.warn(`Missing translation for ${id} in locale ${currentLocale}.`);

    if (AppVersion.isDev) {
      addKeyToLocale(id, currentLocale, fallback);
    }
  }

  if (!sentence || currentLocale === "en") {
    sentence = fallback ? fallback : id;
  }

  if (variables) {
    return variablesInTranslation(sentence, variables);
  }

  return sentence;
}

export { localeSettingsKey, getTranslation, variablesInTranslation };
export default LocaleContext;
