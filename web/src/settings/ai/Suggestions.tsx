import { Show } from "solid-js";
import { t } from "../../lib/i18n";
import { changeSettings, meta, settings } from "../../state/session";
import { Switch } from "../../ui/Switch";
import { NoModel } from "../NoModel";
import { Part } from "../Part";

export function Suggestions() {
  const llm = () => !!meta.data?.llm;
  return (
    <Part id="suggestions">
      <h2>{t("Suggestions for you")}</h2>
      <Switch
        label={t("Let a language model choose")}
        hint={t("It sees your titles, ratings and moods, never notes or names.")}
        disabled={!llm()}
        on={llm() && settings().ai}
        onChange={(ai) => changeSettings({ ai })}
      />
      <Show when={llm() && settings().ai}>
        <label class="switch">
          <span>
            {t("Pick new ones every day at")}
            <small class="muted">{t("Until then you'll see the last ones. If you want others sooner, there's a button on Start.")}</small>
          </span>
          <input class="input clock" type="time" required value={settings().ai_at} onChange={(e) => e.currentTarget.value && changeSettings({ ai_at: e.currentTarget.value })} />
        </label>
      </Show>
      <Show when={meta.data?.llm === false}>
        <NoModel />
      </Show>
    </Part>
  );
}
