import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Lock, Monitor, Moon, Sun } from "lucide-react";
import { supportedLanguages, type SupportedLanguage } from "../i18n";
import { Icon, Segmented, Select, type SegmentedOption } from "../ui";
import { useThemePreference, type ThemePreference } from "./theme";

const appearanceOptions = [
  { value: "light", labelKey: "app.appearanceLight", icon: Sun },
  { value: "dark", labelKey: "app.appearanceDark", icon: Moon },
  { value: "system", labelKey: "app.appearanceSystem", icon: Monitor },
] as const;

const languageNameKeys = {
  en: "app.languageEnglish",
  sk: "app.languageSlovak",
  cs: "app.languageCzech",
  hu: "app.languageHungarian",
} as const satisfies Record<SupportedLanguage, string>;

/** The one bar of the application: product name, project, language, appearance. */
export function TopBar({ children }: { children?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { preference, setPreference } = useThemePreference();
  const themeOptions: Array<SegmentedOption<ThemePreference>> = appearanceOptions.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
    icon: option.icon,
  }));

  return (
    <header
      data-ui="top-bar"
      className="on-frame flex min-h-14 min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-[18px] py-2"
    >
      <h1 className="type-wordmark whitespace-nowrap">
        Line <span className="font-medium italic text-honey">&</span> Tone
      </h1>
      {children}
      <div className="ml-auto flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <span className="type-meta inline-flex items-center gap-[6px] text-muted">
          <Icon icon={Lock} size={14} />
          {t("app.localProcessing")}
        </span>
        <div className="w-[150px]">
        <Select
          id="language-select"
          aria-label={t("app.language")}
          value={i18n.resolvedLanguage ?? "en"}
          onChange={(event) => void i18n.changeLanguage(event.target.value as SupportedLanguage)}
        >
          {supportedLanguages.map((language) => (
            <option key={language} value={language}>
              {t(languageNameKeys[language])}
            </option>
          ))}
        </Select>
        </div>
        <Segmented
          label={t("app.appearance")}
          labelHidden
          value={preference}
          options={themeOptions}
          onChange={setPreference}
        />
      </div>
    </header>
  );
}
