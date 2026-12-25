import { Show } from "solid-js";
import { t } from "../../lib/i18n";
import type { Settings } from "../../lib/types";
import { changeSettings, meta, settings } from "../../state/session";
import { Segmented } from "../../ui/Segmented";
import { Switch } from "../../ui/Switch";
import { NoModel } from "../NoModel";
import { Part } from "../Part";

const COUNTS = (["3", "5", "8"] as const).map((value) => ({ value, label: value }));

export function ChatSettings() {
  return (
    <Part id="chat">
      <h2>{t("Chat")}</h2>
      <Show when={meta.data?.llm} fallback={<Switch label={t("Show the chat button")} disabled on={false} onChange={() => {}} />}>
        <Switch label={t("Show the chat button")} hint={t("Ask for films and shows in your own words.")} on={settings().chat} onChange={(chat) => changeSettings({ chat })} />
        <h3>{t("What it suggests")}</h3>
        <Switch
          label={t("Only what I can watch right now")}
          hint={t("On your services or in your library")}
          on={settings().chat_available}
          onChange={(chat_available) => changeSettings({ chat_available })}
        />
        <Switch label={t("Also what I have already seen")} on={settings().chat_seen} onChange={(chat_seen) => changeSettings({ chat_seen })} />
        <div class="switch">
          <span>
            {t("Titles per answer")}
            <small class="muted">{t("At most")}</small>
          </span>
          <Segmented
            label={t("Titles per answer")}
            value={`${settings().chat_count}` as "3" | "5" | "8"}
            options={COUNTS}
            onChange={(count) => changeSettings({ chat_count: Number(count) as Settings["chat_count"] })}
          />
        </div>
        <h3>{t("What it knows about you")}</h3>
        <Switch
          label={t("Use my diary")}
          hint={t("It knows what you like and can read your entries, including your notes.")}
          on={settings().chat_diary}
          onChange={(chat_diary) => changeSettings({ chat_diary })}
        />
        <label class="labelled">
          {t("Always keep in mind")}
          <textarea
            class="input"
            rows={2}
            maxlength={500}
            placeholder={t("No horror, we watch with kids")}
            value={settings().chat_note}
            onInput={(e) => changeSettings({ chat_note: e.currentTarget.value }, 600)}
          />
        </label>
      </Show>
      <Show when={meta.data?.llm === false}>
        <NoModel />
      </Show>
    </Part>
  );
}
