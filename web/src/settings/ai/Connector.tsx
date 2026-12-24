// Choose a provider, connect to it, pick one of its models. Nothing is saved before the last step.
import { createSignal, For, Show, snapshot, untrack } from "solid-js";
import { api } from "../../lib/api";
import { known, t } from "../../lib/i18n";
import type { AiChange, AiModel, AiPart, AiPreset } from "../../lib/types";
import { createBusy } from "../../ui/buttons";
import { ModelList } from "./ModelList";
import { hostOf, initials, presetOf, privacy } from "./providers";

type Props = {
  part: "chat" | "embed";
  presets: AiPreset[];
  /** what is saved now */
  saved: AiPart;
  /** another line above the save button, about what else the choice changes */
  note?: (url: string, models: AiModel[]) => string;
  onSave: (change: AiChange, models: AiModel[]) => Promise<void>;
};

const OTHER = "other";

export function Connector(props: Props) {
  // where the form starts
  const saved = untrack(() => snapshot(props.saved));
  const savedProvider = untrack(() => saved.url && (presetOf(props.presets, saved.url)?.name ?? OTHER));
  const [provider, setProvider] = createSignal(savedProvider);
  const [url, setUrl] = createSignal(saved.url);
  const [key, setKey] = createSignal("");
  const [models, setModels] = createSignal<AiModel[] | null>(null);
  const [error, setError] = createSignal("");
  const { busy, run } = createBusy();
  let latest = 0;

  const preset = () => props.presets.find((p) => p.name === provider());
  const hasSavedKey = () => saved.has_key && url().trim() === saved.url;

  /** Another address or key: what was listed belongs to the old one. */
  const forget = () => {
    latest++;
    setModels(null);
    setError("");
  };
  const choose = (name: string, address: string) => {
    forget();
    setProvider(name);
    setKey("");
    setUrl(savedProvider === name ? saved.url : address);
  };
  const connect = () =>
    run(async () => {
      forget();
      const mine = latest;
      try {
        const found = await api.aiModels(props.part, url().trim(), key().trim() || undefined);
        if (mine === latest) setModels(found);
      } catch (e) {
        if (mine === latest) setError((e as Error).message);
      }
    });

  return (
    <div class="connector">
      <div class="providers" role="radiogroup" aria-label={t("Provider")}>
        <For each={props.presets} keyed={(p) => p.name}>
          {(p) => (
            <Provider
              part={props.part}
              short={initials(p().label)}
              label={p().label}
              hint={p().local ? t("On your own computer") : t("Online, needs a key")}
              chosen={provider() === p().name}
              onChoose={() => choose(p().name, p().url)}
            />
          )}
        </For>
        <Provider part={props.part} short="···" label={t("Other")} hint={t("OpenAI-compatible")} chosen={provider() === OTHER} onChoose={() => choose(OTHER, "")} />
      </div>

      <Show when={provider()}>
        <form
          class="stack wide"
          onSubmit={(e) => {
            e.preventDefault();
            connect();
          }}
        >
          <label class="labelled">
            {t("Address")}
            <input
              class="input"
              type="url"
              required
              autocomplete="off"
              autocapitalize="none"
              spellcheck={false}
              placeholder="https://example.com/v1"
              value={url()}
              onInput={(e) => {
                forget();
                setUrl(e.currentTarget.value);
              }}
            />
            <Show when={preset()?.local}>
              <small>{t("If matinee runs in Docker, write host.docker.internal instead of localhost.")}</small>
            </Show>
            <Show when={provider() === OTHER}>
              <small>{t("It usually ends in /v1.")}</small>
            </Show>
          </label>
          <Show when={preset()?.needs_key || provider() === OTHER || hasSavedKey()}>
            <div class="labelled">
              <label for={`key-${props.part}`}>{provider() === OTHER ? t("API key, if it needs one") : t("API key")}</label>
              <input
                id={`key-${props.part}`}
                class="input"
                type="password"
                autocomplete="off"
                required={!!preset()?.needs_key && !hasSavedKey()}
                placeholder={hasSavedKey() ? t("Saved, type to replace it") : ""}
                value={key()}
                onInput={(e) => {
                  forget();
                  setKey(e.currentTarget.value);
                }}
              />
              <Show when={preset()?.key_url}>
                {(link) => (
                  <a class="inline-link" href={link()} target="_blank" rel="noreferrer">
                    {t("Get a key at {host}", { host: hostOf(link()) })}
                  </a>
                )}
              </Show>
            </div>
          </Show>
          <Show when={privacy(props.part, preset())}>
            <p class="notice">{privacy(props.part, preset())}</p>
          </Show>
          <button type="submit" class={["button", { quiet: !!models(), busy: busy() }]}>
            {busy() ? t("Connecting…") : models() ? t("Connect again") : t("Connect")}
          </button>
          <Show when={error()}>
            <p class="error" role="alert">
              {known(error())}
            </p>
          </Show>
        </form>
      </Show>

      <Show when={models()}>
        {(found) => (
          <ModelList
            part={props.part}
            models={found()}
            current={url().trim() === saved.url ? saved.model : ""}
            note={props.note?.(url().trim(), found())}
            onSave={(model) => props.onSave({ url: url().trim(), key: key().trim() || undefined, model }, found())}
          />
        )}
      </Show>
    </div>
  );
}

function Provider(props: { part: string; short: string; label: string; hint: string; chosen: boolean; onChoose: () => void }) {
  return (
    <label class="choice provider">
      <input type="radio" name={`provider-${props.part}`} checked={props.chosen} onChange={() => props.onChoose()} />
      <span class="initials" aria-hidden="true">
        {props.short}
      </span>
      <span>
        <strong>{props.label}</strong>
        <small class="muted">{props.hint}</small>
      </span>
    </label>
  );
}
