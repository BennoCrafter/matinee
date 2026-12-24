import { For, onSettled, Show } from "solid-js";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { ChatStatus, Settings } from "../lib/types";
import { changeSettings, me, meta, settings } from "../state/session";
import { notify } from "../ui/Capsule";
import { Loaded } from "../ui/Loaded";
import { Segmented } from "../ui/Segmented";
import { Switch } from "../ui/Switch";
import { Progress } from "./ai/LanguageModel";
import { NoModel } from "./NoModel";

const COUNTS = (["3", "5", "8"] as const).map((value) => ({ value, label: value }));

export function ChatSettings() {
  useLoad(meta);
  return (
    <Loaded from={meta} waiting={<div class="skeleton rows" />}>
      {(data) => (
        <Show when={data().llm} fallback={<Off />}>
          <section>
            <Switch label={t("Show the chat button")} hint={t("Ask for films and shows in your own words.")} on={settings().chat} onChange={(chat) => changeSettings({ chat })} />
          </section>
          <section>
            <h2>{t("What it suggests")}</h2>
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
          </section>
          <section>
            <h2>{t("What it knows about you")}</h2>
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
          </section>
          <Behind />
        </Show>
      )}
    </Loaded>
  );
}

function Off() {
  return (
    <section>
      <Switch label={t("Show the chat button")} disabled on={false} onChange={() => {}} />
      <NoModel />
    </section>
  );
}

function Behind() {
  const status = useLoad(createLoad(api.chatStatus));
  onSettled(() => {
    const timer = setInterval(() => status.data?.building && status.reload(), 3000);
    return () => clearInterval(timer);
  });
  const choose = async (model: string) => {
    try {
      await api.savePlugin("service.llm", { options: { model } });
    } catch (e) {
      notify((e as Error).message);
    }
    await status.reload();
  };
  return (
    <section>
      <h2>{t("Behind the scenes")}</h2>
      <Loaded from={status} waiting={<div class="skeleton rows" />}>
        {(data) => (
          <>
            <Model status={data()} onChoose={choose} />
            <h3>{t("Search by meaning")}</h3>
            <Show when={data().embed_model} fallback={<p class="muted small">{t("Not set up. The chat can only search by things like name, genre and year.")}</p>}>
              <Progress search={data()} />
            </Show>
            <Show when={me().admin}>
              <a class="inline-link" href="/settings/model">
                {t("Language model settings")}
              </a>
            </Show>
          </>
        )}
      </Loaded>
    </section>
  );
}

function Model(props: { status: ChatStatus; onChoose: (model: string) => void }) {
  // the one in use may be missing on the server by now
  const models = () => [...new Set([props.status.model, ...props.status.models])];
  return (
    <Show
      when={me().admin && props.status.models.length}
      fallback={
        <div class="switch">
          <span>
            {t("Language model")}
            <small class="muted">{props.status.model}</small>
          </span>
        </div>
      }
    >
      <label class="labelled">
        {t("Language model")}
        <select class="input" onChange={(e) => props.onChoose(e.currentTarget.value)}>
          <For each={models()}>
            {(model) => (
              <option value={model} selected={model === props.status.model}>
                {model}
              </option>
            )}
          </For>
        </select>
        <small>{t("Everyone in the household uses the same one.")}</small>
      </label>
    </Show>
  );
}
