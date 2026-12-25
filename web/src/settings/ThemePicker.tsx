import { For, Show } from "solid-js";
import { t } from "../lib/i18n";
import { classesOf, paletteVars, PRESETS } from "../lib/theme";
import type { ThemeChoice } from "../lib/types";
import { changeSettings, meta, settings } from "../state/session";
import { Segmented } from "../ui/Segmented";
import { Icon } from "../ui/Icon";
import { Part } from "./Part";

const OWN = "#2f62b5"; // where "Own colour" starts

export function ThemePicker() {
  const theme = () => settings().theme;
  const set = (patch: Partial<ThemeChoice>, wait?: number) => changeSettings({ theme: { ...theme(), ...patch } }, wait);
  const own = () => !theme().name && !!theme().color;
  return (
    <Part id="theme">
      <h2>{t("Theme")}</h2>
      <Segmented
        label={t("Light or dark")}
        value={theme().mode ?? "auto"}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "auto", label: t("Like the device") },
          { value: "light", label: t("Light") },
          { value: "dark", label: t("Dark") },
        ]}
      />
      <div class="themes" role="radiogroup" aria-label={t("Theme")}>
        <ThemeCard label="matinee" classes={["neutral"]} chosen={!theme().name && !theme().color} onChoose={() => set({ name: null, color: null })} />
        <For each={meta.data?.themes ?? []} keyed={(x) => x.name}>
          {(x) => <ThemeCard label={x().label} vars={paletteVars(x())} chosen={theme().name === x().name} onChoose={() => set({ name: x().name })} />}
        </For>
        <ThemeCard
          label={t("Own colour")}
          classes={classesOf({ color: theme().color ?? OWN })}
          vars={{ "--tint": theme().color ?? OWN }}
          chosen={own()}
          onChoose={() => set({ name: null, color: theme().color ?? OWN })}
        />
      </div>
      <Show when={own()}>
        <Swatches color={theme().color ?? OWN} onChoose={(color, wait) => set({ color }, wait)} />
      </Show>
    </Part>
  );
}

/** A corner of the app in the theme's own colours, by day and by night. */
function ThemeCard(props: { label: string; classes?: string[]; vars?: Record<string, string>; chosen: boolean; onChoose: () => void }) {
  return (
    <label class="choice">
      <input type="radio" name="theme" checked={props.chosen} onChange={() => props.onChoose()} />
      <span class={["mini-theme", ...(props.classes ?? [])]} style={props.vars} aria-hidden="true">
        <For each={["light", "dark"]}>
          {(scheme) => (
            <span class="mini-app" style={{ "color-scheme": scheme }}>
              <b />
              <span class="mini-card">
                <i class="mini-poster" />
                <span>
                  <i />
                  <i class="quiet" />
                </span>
              </span>
              <span class="mini-row">
                <i class="mini-button" />
                <i class="mini-outline" />
              </span>
            </span>
          )}
        </For>
      </span>
      <span class="choice-name">
        {props.label}
        <Icon name="check" />
      </span>
    </label>
  );
}

function Swatches(props: { color: string; onChoose: (color: string, wait?: number) => void }) {
  const custom = () => !PRESETS.includes(props.color);
  return (
    <div class="swatches" role="radiogroup" aria-label={t("Own colour")}>
      <For each={PRESETS}>
        {(preset) => (
          <label class="swatch" style={{ "--swatch": preset }}>
            <input type="radio" name="colour" checked={props.color === preset} aria-label={t("Colour {n}", { n: PRESETS.indexOf(preset) + 1 })} onChange={() => props.onChoose(preset)} />
          </label>
        )}
      </For>
      <label class={["swatch", "own", { chosen: custom() }]} style={{ "--swatch": custom() ? props.color : "" }}>
        <input type="color" aria-label={t("Your own colour")} value={props.color} onInput={(e) => props.onChoose(e.currentTarget.value, 400)} />
      </label>
    </div>
  );
}
