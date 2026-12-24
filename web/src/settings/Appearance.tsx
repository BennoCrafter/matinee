import { type Lang, t } from "../lib/i18n";
import { changeSettings, settings } from "../state/session";
import { Segmented } from "../ui/Segmented";
import { LayoutPicker } from "./LayoutPicker";
import { ThemePicker } from "./ThemePicker";

export function Appearance() {
  return (
    <>
      <ThemePicker />
      <LayoutPicker />

      <section>
        <h2>{t("Ratings")}</h2>
        <Segmented
          label={t("Ratings")}
          value={settings().scale}
          onChange={(scale) => changeSettings({ scale })}
          options={[
            { value: "stars", label: t("Half stars") },
            { value: "ten", label: t("1 to 10") },
          ]}
        />
      </section>

      <section>
        <h2>{t("Language")}</h2>
        <Segmented<Lang>
          label={t("Language")}
          value={settings().lang}
          onChange={(lang) => changeSettings({ lang })}
          options={[
            { value: "de", label: "Deutsch" },
            { value: "en", label: "English" },
          ]}
        />
      </section>
    </>
  );
}
