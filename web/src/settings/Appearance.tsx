import { For } from "solid-js";
import { type Lang, t } from "../lib/i18n";
import { PRESETS } from "../lib/theme";
import type { Settings } from "../lib/types";
import { changeSettings, settings } from "../state/session";
import { Segmented } from "../ui/Segmented";

const LAYOUTS: { value: Settings["detail"]; label: () => string }[] = [
  { value: "poster", label: () => t("Poster") },
  { value: "stage", label: () => t("Wide picture") },
  { value: "compact", label: () => t("Compact") },
];

export function Appearance() {
  const color = () => settings().theme.color;
  const custom = () => !!color() && !PRESETS.includes(color() ?? "");
  return (
    <>
      <section>
        <h2>{t("Colour")}</h2>
        <div class="swatches" role="radiogroup" aria-label={t("Colour")}>
          <For each={[null, ...PRESETS]}>
            {(preset) => (
              <label class="swatch" style={{ "--swatch": preset ?? "" }}>
                <input
                  type="radio"
                  name="theme"
                  checked={color() === preset}
                  aria-label={preset ? t("Colour {n}", { n: PRESETS.indexOf(preset) + 1 }) : t("Neutral")}
                  onChange={() => changeSettings({ theme: { color: preset } })}
                />
              </label>
            )}
          </For>
          <label class={["swatch", "own", { chosen: custom() }]} style={{ "--swatch": custom() ? (color() ?? "") : "" }}>
            <input type="color" aria-label={t("Your own colour")} value={color() ?? "#2f62b5"} onInput={(e) => changeSettings({ theme: { color: e.currentTarget.value } }, 400)} />
          </label>
        </div>
      </section>

      <section>
        <h2>{t("Title page")}</h2>
        <div class="layouts" role="radiogroup" aria-label={t("Title page")}>
          <For each={LAYOUTS}>
            {(layout) => (
              <label class="layout">
                <input type="radio" name="detail" checked={settings().detail === layout.value} onChange={() => changeSettings({ detail: layout.value })} />
                <span class={["sketch", `sketch-${layout.value}`]} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                {layout.label()}
              </label>
            )}
          </For>
        </div>
      </section>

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
