import { createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import { known, t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { Plugin } from "../lib/types";
import { Loaded } from "../ui/Loaded";
import { Switch } from "../ui/Switch";
import { Part } from "./Part";

export function Plugins() {
  const plugins = useLoad(createLoad(api.plugins));
  return (
    <Loaded from={plugins}>
      {(list) => (
        <>
          <Part id="connections">
            <h2>{t("Connections")}</h2>
            <Cards plugins={list().filter((p) => p.ref !== "service.llm" && !p.ref.startsWith("field."))} onSaved={() => plugins.reload()} />
          </Part>
          <Part id="fields">
            <h2>{t("More fields in the diary")}</h2>
            <Cards plugins={list().filter((p) => p.ref.startsWith("field."))} onSaved={() => plugins.reload()} />
          </Part>
        </>
      )}
    </Loaded>
  );
}

function Cards(props: { plugins: Plugin[]; onSaved: () => void }) {
  return (
    <ul class="plugins">
      <For each={props.plugins} keyed={(p) => p.ref}>
        {(plugin) => (
          <li class="card">
            <PluginCard plugin={plugin()} onSaved={props.onSaved} />
          </li>
        )}
      </For>
    </ul>
  );
}

type Result = { text: string; bad?: boolean };

function PluginCard(props: { plugin: Plugin; onSaved: () => void }) {
  const [typed, setTyped] = createSignal<Record<string, string>>({});
  const [result, setResult] = createSignal<Result | null>(null);
  const [busy, setBusy] = createSignal(false);
  let last = Promise.resolve();

  // one after the other: a click on Test right after typing first saves the field
  const attempt = (action: () => Promise<string>) =>
    (last = last.then(async () => {
      setBusy(true);
      setResult(null);
      try {
        setResult({ text: await action() });
      } catch (e) {
        setResult({ text: known((e as Error).message), bad: true });
      }
      setBusy(false);
    }));

  const save = (change: { enabled?: boolean; options?: Record<string, string> }) =>
    attempt(async () => {
      await api.savePlugin(props.plugin.ref, change);
      props.onSaved();
      return t("Saved");
    });

  return (
    <>
      <Show
        when={props.plugin.switchable}
        fallback={
          <div class="switch">
            <span>
              {known(props.plugin.label)}
              <small class="muted">{known(props.plugin.description)}</small>
            </span>
          </div>
        }
      >
        <Switch label={known(props.plugin.label)} hint={known(props.plugin.description)} on={props.plugin.enabled} onChange={(enabled) => save({ enabled })} />
      </Show>
      <Show when={props.plugin.enabled}>
        <For each={props.plugin.options} keyed={(o) => o.key}>
          {(option) => (
            <label class="labelled">
              {known(option().label)}
              <input
                class="input"
                type={option().secret ? "password" : "text"}
                autocomplete="off"
                autocapitalize="none"
                spellcheck={false}
                placeholder={option().secret && option().set ? t("Saved, type to replace it") : ""}
                value={typed()[option().key] ?? option().value}
                onInput={(e) => setTyped({ ...typed(), [option().key]: e.currentTarget.value })}
                onChange={(e) => save({ options: { [option().key]: e.currentTarget.value.trim() } })}
              />
              <Show when={option().hint}>{(hint) => <small>{known(hint())}</small>}</Show>
            </label>
          )}
        </For>
        <div class="plugin-foot">
          <Show when={props.plugin.options.length || props.plugin.ref.startsWith("service.")}>
            <button type="button" class={["button", "quiet", { busy: busy() }]} onClick={() => attempt(async () => known((await api.testPlugin(props.plugin.ref, typed())).text))}>
              {t("Test")}
            </button>
          </Show>
          <span role="status" class={["small", { error: !!result()?.bad }]}>
            {result()?.text}
          </span>
        </div>
      </Show>
    </>
  );
}
