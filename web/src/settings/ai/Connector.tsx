// Address and key of a provider. It is only saved once it answers.
import { createSignal, For, Show, snapshot, untrack } from "solid-js";
import { api } from "../../lib/api";
import { known, t } from "../../lib/i18n";
import type { AiPreset, AiProvider } from "../../lib/types";
import { createBusy } from "../../ui/buttons";
import { hostOf, initials, presetOf } from "./providers";

const OTHER = "other";

/** provider: the one to change, or none to add one */
export function Connector(props: { presets: AiPreset[]; provider?: AiProvider; onSaved: () => Promise<unknown> }) {
  const saved = untrack(() => props.provider && snapshot(props.provider));
  const [provider, setProvider] = createSignal(untrack(() => (saved ? (presetOf(props.presets, saved.url)?.name ?? OTHER) : "")));
  const [url, setUrl] = createSignal(saved?.url ?? "");
  const [key, setKey] = createSignal("");
  const [error, setError] = createSignal("");
  const { busy, run } = createBusy();

  const preset = () => props.presets.find((p) => p.name === provider());
  const hasSavedKey = () => !!saved?.has_key && url().trim() === saved.url;

  const choose = (name: string, address: string) => {
    setError("");
    setProvider(name);
    setKey("");
    setUrl(address);
  };
  const connect = () =>
    run(async () => {
      setError("");
      try {
        await api.connectAi({ id: saved?.id, url: url().trim(), key: key().trim() || undefined });
        await props.onSaved();
      } catch (e) {
        setError((e as Error).message);
      }
    });

  return (
    <div class="connector">
      <Show when={!saved}>
        <div class="providers" role="radiogroup" aria-label={t("Provider")}>
          <For each={props.presets} keyed={(p) => p.name}>
            {(p) => (
              <Provider
                short={initials(p().label)}
                label={p().label}
                hint={p().local ? t("On your own computer") : t("Online, needs a key")}
                chosen={provider() === p().name}
                onChoose={() => choose(p().name, p().url)}
              />
            )}
          </For>
          <Provider short="···" label={t("Other")} hint={t("OpenAI-compatible")} chosen={provider() === OTHER} onChoose={() => choose(OTHER, "")} />
        </div>
      </Show>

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
                setError("");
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
              <label for={`key-${saved?.id ?? "new"}`}>{provider() === OTHER ? t("API key, if it needs one") : t("API key")}</label>
              <input
                id={`key-${saved?.id ?? "new"}`}
                class="input"
                type="password"
                autocomplete="off"
                required={!!preset()?.needs_key && !hasSavedKey()}
                placeholder={hasSavedKey() ? t("Saved, type to replace it") : ""}
                value={key()}
                onInput={(e) => {
                  setError("");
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
          <button type="submit" class={["button", { busy: busy() }]}>
            {busy() ? t("Connecting…") : t("Connect")}
          </button>
          <Show when={error()}>
            <p class="error" role="alert">
              {known(error())}
            </p>
          </Show>
        </form>
      </Show>
    </div>
  );
}

function Provider(props: { short: string; label: string; hint: string; chosen: boolean; onChoose: () => void }) {
  return (
    <label class="choice provider">
      <input type="radio" name="provider" checked={props.chosen} onChange={() => props.onChoose()} />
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
