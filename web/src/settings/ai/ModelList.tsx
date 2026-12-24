import { createSignal, For, Show, untrack } from "solid-js";
import { known, t } from "../../lib/i18n";
import type { AiModel } from "../../lib/types";
import { createBusy } from "../../ui/buttons";
import { findModels } from "./providers";

const SEARCHABLE = 8; // more than this get a search field
const MANY = 40; // some providers have hundreds; the search finds the rest

export function ModelList(props: { part: "chat" | "embed"; models: AiModel[]; current: string; note?: string; onSave: (model: string) => Promise<void> }) {
  const [query, setQuery] = createSignal("");
  const [picked, setPicked] = createSignal(untrack(() => (props.models.some((m) => m.name === props.current && m[props.part]) ? props.current : "")));
  const [error, setError] = createSignal("");
  const { busy, run } = createBusy();
  const shown = () => findModels(props.models, props.part, query());
  const save = () =>
    run(async () => {
      setError("");
      try {
        await props.onSave(picked());
      } catch (e) {
        setError((e as Error).message);
      }
    });

  return (
    <div class="models">
      <h3>{t("Models")}</h3>
      <Show when={!props.models.some((m) => m[props.part])}>
        <p class="notice" role="status">
          {props.part === "chat" ? t("This server has no model for a chat yet.") : t("This server has no model for the search by meaning.")}
        </p>
      </Show>
      <Show when={props.models.length > SEARCHABLE}>
        <input class="input" type="search" placeholder={t("Search models")} aria-label={t("Search models")} value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
      </Show>
      <div class="model-list" role="radiogroup" aria-label={t("Models")}>
        <For each={shown().slice(0, MANY)} keyed={(m) => m.name}>
          {(model) => (
            <label class={["model", { unfit: !model()[props.part] }]}>
              <input type="radio" name={`model-${props.part}`} checked={picked() === model().name} disabled={!model()[props.part]} onChange={() => setPicked(model().name)} />
              <span>{model().name}</span>
              <small class="muted">{[model().size, model().chat && t("Chat"), model().embed && t("Search by meaning")].filter(Boolean).join(" · ")}</small>
            </label>
          )}
        </For>
      </div>
      <Show when={query() && !shown().length}>
        <p class="muted">{t("No model with this name.")}</p>
      </Show>
      <Show when={shown().length > MANY}>
        <p class="muted small">{t("{n} more, use the search.", { n: shown().length - MANY })}</p>
      </Show>
      <Show when={props.note}>
        <p class="notice">{props.note}</p>
      </Show>
      <button type="button" class={["button", { busy: busy() }]} disabled={!picked()} onClick={save}>
        {picked() ? t("Use {model}", { model: picked() }) : t("Pick a model")}
      </button>
      <Show when={error()}>
        <p class="error" role="alert">
          {known(error())}
        </p>
      </Show>
    </div>
  );
}
