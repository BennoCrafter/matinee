import { createSignal, For, Show } from "solid-js";
import { api } from "../../lib/api";
import { t } from "../../lib/i18n";
import type { Ai, AiProvider } from "../../lib/types";
import { ask } from "../../ui/Ask";
import { notify } from "../../ui/Capsule";
import { Icon } from "../../ui/Icon";
import { Part } from "../Part";
import { Connector } from "./Connector";
import { hostOf, initials, presetOf } from "./providers";

type Props = { ai: Ai; onSaved: () => Promise<unknown> };

export function Providers(props: Props) {
  const [adding, setAdding] = createSignal(false);
  const none = () => !props.ai.providers.length;
  const saved = async () => {
    await props.onSaved();
    setAdding(false);
  };
  return (
    <Part id="providers">
      <h2>{t("Providers")}</h2>
      <p class="muted">{t("Where your models run, at home or online. Connect one here once, then choose under Models what it does. This is for the whole household.")}</p>
      <Show when={!none()}>
        <ul class="plugins">
          <For each={props.ai.providers} keyed={(p) => p.id}>
            {(provider) => (
              <li class="card">
                <Provider ai={props.ai} provider={provider()} onSaved={props.onSaved} />
              </li>
            )}
          </For>
        </ul>
        <button type="button" class="button quiet" aria-expanded={adding() ? "true" : "false"} onClick={() => setAdding(!adding())}>
          <Icon name={adding() ? "close" : "plus"} />
          {adding() ? t("Cancel") : t("Add a provider")}
        </button>
      </Show>
      <Show when={none() || adding()}>
        <Connector presets={props.ai.presets} onSaved={saved} />
      </Show>
    </Part>
  );
}

function Provider(props: Props & { provider: AiProvider }) {
  const [changing, setChanging] = createSignal(false);
  const host = () => hostOf(props.provider.url);
  const label = () => presetOf(props.ai.presets, props.provider.url)?.label;
  const busy = () => Object.values(props.ai.jobs).some((job) => job.provider === props.provider.id);

  const remove = async () => {
    const sure = await ask({
      title: t("Remove {name}?", { name: label() ?? host() }),
      text: busy() ? t("One of your models runs there. You'll have to choose another one for it, and enter the key again if you come back.") : t("If you come back, you'll have to enter the key again."),
      actions: [{ label: t("Remove"), value: "yes", danger: true }],
    });
    if (!sure) return;
    await api.disconnectAi(props.provider.id).catch((e: Error) => notify(e.message));
    await props.onSaved();
  };
  const saved = async () => {
    await props.onSaved();
    setChanging(false);
  };

  return (
    <>
      <div class="server">
        <span class="initials" aria-hidden="true">
          {label() ? initials(label() ?? "") : "···"}
        </span>
        <span>
          <strong>{label() ?? host()}</strong>
          <small class="muted">{props.provider.removable ? host() : t("{host}, from the server's environment", { host: host() })}</small>
        </span>
        <button
          type="button"
          class="button quiet"
          aria-expanded={changing() ? "true" : "false"}
          aria-label={changing() ? undefined : t("Change {name}", { name: label() ?? host() })}
          onClick={() => setChanging(!changing())}
        >
          {changing() ? t("Cancel") : t("Change")}
        </button>
      </div>
      <Show when={changing()}>
        <Connector presets={props.ai.presets} provider={props.provider} onSaved={saved} />
        <Show when={props.provider.removable}>
          <button type="button" class="button text danger" onClick={remove}>
            {t("Remove this provider")}
          </button>
        </Show>
      </Show>
    </>
  );
}
