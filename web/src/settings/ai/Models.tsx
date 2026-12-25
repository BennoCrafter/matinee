// Which model does what. Each job can use another provider.
import { createSignal, For, Show, untrack } from "solid-js";
import { api } from "../../lib/api";
import { known, t } from "../../lib/i18n";
import { createLoad, useLoad } from "../../lib/load";
import type { Ai, AiJob, AiJobName } from "../../lib/types";
import { createBusy } from "../../ui/buttons";
import { notify } from "../../ui/Capsule";
import { Loaded } from "../../ui/Loaded";
import { Segmented } from "../../ui/Segmented";
import { Switch } from "../../ui/Switch";
import { Part } from "../Part";
import { ModelList } from "./ModelList";
import { nameOf, presetOf, privacy } from "./providers";

type Props = { ai: Ai; onSaved: () => Promise<unknown> };

const TIMEOUTS = ["60", "120", "300", "600"] as const;

export function Models(props: Props) {
  const save = async (patch: Parameters<typeof api.saveAi>[0]) => {
    await api.saveAi(patch).catch((e: Error) => notify(e.message));
    await props.onSaved();
  };
  return (
    <Part id="models">
      <h2>{t("Models")}</h2>
      <Show when={props.ai.providers.length} fallback={<p class="muted">{t("Connect a provider first.")}</p>}>
        <Job {...props} job="chat" title={t("Chat")} hint={t("Answers questions. Take the best one you have.")} empty={t("Off")} />
        <Show when={props.ai.jobs.chat.model}>
          <Job {...props} job="picks" title={t("Suggestions")} hint={t("Picks what you see on Start, once a day for everyone.")} empty={t("The same as in the chat")} />
          <Job {...props} job="embed" title={t("Search by meaning")} hint={t("Finds titles by what they're about, so you can ask for “a sad film about friendship”. It needs its own small model.")} empty={t("Off")} />
          <Show when={props.ai.jobs.embed.model}>
            <Progress search={props.ai.search} />
          </Show>
          <Switch label={t("Use AI in matinee")} hint={t("Without it there's no chat, and suggestions only go by your lists and ratings.")} on={props.ai.enabled} onChange={(enabled) => save({ enabled })} />
          <div class="switch">
            <span>
              {t("How long an answer may take")}
              <small class="muted">{t("In minutes. A model at home can need a while.")}</small>
            </span>
            <Segmented
              label={t("How long an answer may take")}
              value={String(props.ai.timeout) as (typeof TIMEOUTS)[number]}
              options={TIMEOUTS.map((value) => ({ value, label: String(Number(value) / 60) }))}
              onChange={(timeout) => save({ timeout: Number(timeout) })}
            />
          </div>
          <Test />
        </Show>
      </Show>
    </Part>
  );
}

function Job(props: Props & { job: AiJobName; title: string; hint: string; empty: string }) {
  const [changing, setChanging] = createSignal(false);
  const [error, setError] = createSignal("");
  const { busy, run } = createBusy();
  const job = () => props.ai.jobs[props.job];
  const save = async (next: AiJob) => {
    await api.saveAi({ jobs: { [props.job]: next } });
    await props.onSaved();
    setChanging(false);
  };
  const clear = () =>
    run(async () => {
      setError("");
      await save({ provider: "", model: "" }).catch((e: Error) => setError(e.message));
    });
  return (
    <div class="card job">
      <div class="job-head">
        <span>
          <strong>{props.title}</strong>
          <small class="muted">{props.hint}</small>
          <span class={["job-model", { muted: !job().model }]}>{job().model ? `${job().model} · ${nameOf(props.ai, job().provider)}` : props.empty}</span>
        </span>
        <button
          type="button"
          class="button quiet"
          aria-expanded={changing() ? "true" : "false"}
          aria-label={changing() ? undefined : t("Choose a model: {name}", { name: props.title })}
          onClick={() => setChanging(!changing())}
        >
          {changing() ? t("Cancel") : job().model ? t("Change") : t("Choose")}
        </button>
      </div>
      <Show when={changing()}>
        <Chooser ai={props.ai} job={props.job} onSave={save} />
        <Show when={job().model && props.job !== "chat"}>
          <button type="button" class={["button", "text", { danger: props.job === "embed", busy: busy() }]} onClick={clear}>
            {props.job === "picks" ? t("Use the same as in the chat") : t("Turn the search by meaning off")}
          </button>
        </Show>
        <Show when={error()}>
          <p class="error" role="alert">
            {known(error())}
          </p>
        </Show>
      </Show>
    </div>
  );
}

function Chooser(props: { ai: Ai; job: AiJobName; onSave: (job: AiJob) => Promise<void> }) {
  const [provider, setProvider] = createSignal(untrack(() => props.ai.jobs[props.job].provider || props.ai.jobs.chat.provider || props.ai.providers[0].id));
  return (
    <>
      <Show when={props.ai.providers.length > 1}>
        <label class="labelled">
          {t("Provider")}
          <select class="input" onChange={(e) => setProvider(e.currentTarget.value)}>
            <For each={props.ai.providers}>
              {(p) => (
                <option value={p.id} selected={p.id === provider()}>
                  {nameOf(props.ai, p.id)}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
      <Show keyed when={provider()}>
        {(id) => <Offered ai={props.ai} job={props.job} provider={id} onSave={(model) => props.onSave({ provider: id, model })} />}
      </Show>
    </>
  );
}

function Offered(props: { ai: Ai; job: AiJobName; provider: string; onSave: (model: string) => Promise<void> }) {
  const models = useLoad(createLoad(() => api.aiModels(props.provider)));
  const url = () => props.ai.providers.find((p) => p.id === props.provider)?.url ?? "";
  const current = () => (props.ai.jobs[props.job].provider === props.provider ? props.ai.jobs[props.job].model : "");
  return (
    <Loaded from={models}>
      {(found) => <ModelList job={props.job} models={found()} current={current()} note={privacy(props.job, presetOf(props.ai.presets, url()))} onSave={props.onSave} />}
    </Loaded>
  );
}

function Progress(props: { search: Ai["search"] }) {
  return (
    <>
      <p class="muted small">
        {t("It knows what {known} of {total} titles are about.", { known: props.search.known, total: props.search.total })} {props.search.building ? t("More are being added. You don't have to do anything.") : ""}
      </p>
      <Show when={props.search.building}>
        <progress aria-label={t("Search by meaning")} value={props.search.known} max={props.search.total || 1} />
      </Show>
    </>
  );
}

function Test() {
  const [result, setResult] = createSignal<{ text: string; bad: boolean } | null>(null);
  const { busy, run } = createBusy();
  const test = () =>
    run(async () => {
      setResult(null);
      try {
        setResult({ text: (await api.testAi()).text, bad: false });
      } catch (e) {
        setResult({ text: (e as Error).message, bad: true });
      }
    });
  return (
    <div class="plugin-foot">
      <button type="button" class={["button", "quiet", { busy: busy() }]} onClick={test}>
        {t("Test the models")}
      </button>
      <span role="status" class={["small", { error: !!result()?.bad }]}>
        {busy() ? t("Asking the model… this can take a minute.") : known(result()?.text ?? "")}
      </span>
    </div>
  );
}
