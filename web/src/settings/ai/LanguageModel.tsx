// For admins: which server answers the chat, and which one searches by meaning.
import { createSignal, onSettled, Show } from "solid-js";
import { api } from "../../lib/api";
import { known, t } from "../../lib/i18n";
import { createLoad, type Load, useLoad } from "../../lib/load";
import type { Ai, AiChange, AiModel, AiPart, AiPreset } from "../../lib/types";
import { meta } from "../../state/session";
import { createBusy } from "../../ui/buttons";
import { notify } from "../../ui/Capsule";
import { Loaded } from "../../ui/Loaded";
import { Segmented } from "../../ui/Segmented";
import { Switch } from "../../ui/Switch";
import { Connector } from "./Connector";
import { ModelList } from "./ModelList";
import { embedAfter, hostOf, initials, presetOf, privacy } from "./providers";

type Patch = Parameters<typeof api.saveAi>[0];
type Save = (patch: Patch) => Promise<void>;

export function LanguageModel() {
  const ai = useLoad(createLoad(api.ai));
  const save: Save = async (patch) => {
    await api.saveAi(patch);
    await Promise.all([ai.reload(), meta.reload()]); // meta: whether there is a chat at all
  };
  onSettled(() => {
    const timer = setInterval(() => ai.data?.search.building && ai.reload(), 3000);
    return () => clearInterval(timer);
  });
  return (
    <Loaded from={ai} waiting={<div class="skeleton rows" />}>
      {(data) => (
        <Show when={data().chat.url && data().chat.model} fallback={<First ai={data()} save={save} />}>
          <Configured ai={data()} from={ai} save={save} />
        </Show>
      )}
    </Loaded>
  );
}

/** Nothing set up yet. */
function First(props: { ai: Ai; save: Save }) {
  return (
    <section>
      <p class="muted">{t("The language model answers in the chat and picks your suggestions. Where should it run?")}</p>
      <Connector part="chat" presets={props.ai.presets} saved={props.ai.chat} onSave={(chat) => props.save({ enabled: true, chat })} />
    </section>
  );
}

function Configured(props: { ai: Ai; from: Load<Ai>; save: Save }) {
  const toggle = async (enabled: boolean) => {
    props.from.change((ai) => void (ai.enabled = enabled));
    try {
      await props.save({ enabled });
    } catch (e) {
      notify((e as Error).message);
      await props.from.reload();
    }
  };
  return (
    <>
      <section>
        <Switch label={t("Use the language model")} hint={t("Without it there's no chat, and suggestions only go by your lists and ratings.")} on={props.ai.enabled} onChange={toggle} />
      </section>
      <Chat ai={props.ai} save={props.save} />
      <Search ai={props.ai} save={props.save} />
      <Test />
    </>
  );
}

function Chat(props: { ai: Ai; save: Save }) {
  const [changing, setChanging] = createSignal(false);
  const note = (url: string, models: AiModel[]) => {
    const embed = embedAfter(props.ai, url, models);
    if (!embed) return "";
    if (embed.url) return t("The search by meaning stays on {host}.", { host: hostOf(embed.url) });
    return t("Search by meaning will be turned off, because this server doesn't have {model}.", { model: props.ai.embed.model });
  };
  const save = async (chat: AiChange, models: AiModel[]) => {
    const embed = embedAfter(props.ai, chat.url, models);
    await props.save({ chat, ...(embed ? { embed } : {}) });
    setChanging(false);
  };
  return (
    <section>
      <h2>{t("Chat and suggestions")}</h2>
      <Server presets={props.ai.presets} part={props.ai.chat} changing={changing()} onChange={() => setChanging(!changing())} name={t("Change the model for chat and suggestions")} />
      <Show when={changing()}>
        <Connector part="chat" presets={props.ai.presets} saved={props.ai.chat} note={note} onSave={save} />
      </Show>
    </section>
  );
}

function Search(props: { ai: Ai; save: Save }) {
  const [changing, setChanging] = createSignal(false);
  const [error, setError] = createSignal("");
  const embed = () => props.ai.embed;
  const own = () => !!embed().url;
  const save = async (change: AiChange) => {
    await props.save({ embed: change });
    setChanging(false);
  };
  const turnOff = async () => {
    setError("");
    try {
      await save({ url: "", model: "" });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section>
      <h2>{t("Search by meaning")}</h2>
      <p class="muted">{t("Finds titles by what they're about, so you can ask for “a sad film about friendship”. It needs its own small model.")}</p>
      <Show
        when={embed().model}
        fallback={
          <button type="button" class="button quiet" aria-expanded={changing() ? "true" : "false"} onClick={() => setChanging(!changing())}>
            {changing() ? t("Cancel") : t("Set up")}
          </button>
        }
      >
        <Server
          presets={props.ai.presets}
          part={own() ? embed() : { ...props.ai.chat, model: embed().model }}
          changing={changing()}
          onChange={() => setChanging(!changing())}
          name={t("Change the model for the search by meaning")}
        />
        <Show when={!changing()}>
          <Progress search={props.ai.search} />
        </Show>
      </Show>
      <Show when={changing()}>
        <SearchEditor ai={props.ai} onSave={save} />
        <Show when={embed().model}>
          <button type="button" class="button text danger" onClick={turnOff}>
            {t("Turn the search by meaning off")}
          </button>
        </Show>
        <Show when={error()}>
          <p class="error" role="alert">
            {known(error())}
          </p>
        </Show>
      </Show>
    </section>
  );
}

function SearchEditor(props: { ai: Ai; onSave: (change: AiChange) => Promise<void> }) {
  const [where, setWhere] = createSignal<"same" | "own">(() => (props.ai.embed.url ? "own" : "same"));
  return (
    <>
      <Segmented
        label={t("Server for the search by meaning")}
        value={where()}
        onChange={setWhere}
        options={[
          { value: "same", label: t("Same server") },
          { value: "own", label: t("Another server") },
        ]}
      />
      <Show when={where() === "own"} fallback={<SameServer ai={props.ai} onSave={props.onSave} />}>
        <Connector part="embed" presets={props.ai.presets} saved={props.ai.embed} onSave={props.onSave} />
      </Show>
    </>
  );
}

function SameServer(props: { ai: Ai; onSave: (change: AiChange) => Promise<void> }) {
  // asked as the chat: only then the server uses the key that belongs to this address
  const models = useLoad(createLoad(() => api.aiModels("chat", props.ai.chat.url)));
  return (
    <Loaded from={models}>
      {(found) => <ModelList part="embed" models={found()} current={props.ai.embed.url ? "" : props.ai.embed.model} note={privacy("embed", presetOf(props.ai.presets, props.ai.chat.url))} onSave={(model) => props.onSave({ url: "", model })} />}
    </Loaded>
  );
}

function Server(props: { presets: AiPreset[]; part: AiPart; changing: boolean; onChange: () => void; name: string }) {
  const label = () => presetOf(props.presets, props.part.url)?.label;
  return (
    <div class="card server">
      <span class="initials" aria-hidden="true">
        {label() ? initials(label() ?? "") : "···"}
      </span>
      <span>
        <strong>{props.part.model}</strong>
        <small class="muted">{[label() ?? t("Other server"), hostOf(props.part.url)].join(" · ")}</small>
      </span>
      <button type="button" class="button quiet" aria-expanded={props.changing ? "true" : "false"} aria-label={props.changing ? undefined : props.name} onClick={() => props.onChange()}>
        {props.changing ? t("Cancel") : t("Change")}
      </button>
    </div>
  );
}

export function Progress(props: { search: Ai["search"] }) {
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
    <section>
      <h2>{t("Does it work?")}</h2>
      <div class="plugin-foot">
        <button type="button" class={["button", "quiet", { busy: busy() }]} onClick={test}>
          {t("Test")}
        </button>
        <span role="status" class={["small", { error: !!result()?.bad }]}>
          {busy() ? t("Asking the model… this can take a minute.") : known(result()?.text ?? "")}
        </span>
      </div>
    </section>
  );
}
