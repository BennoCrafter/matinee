import { createMemo, createSignal, For, Show, untrack } from "solid-js";
import { known, t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import type { Meta } from "../lib/types";
import { changeSettings, meta, settings } from "../state/session";
import { Loaded } from "../ui/Loaded";
import { imageUrl } from "../ui/Poster";
import { Switch } from "../ui/Switch";
import { NoModel } from "./NoModel";
import { SourceOrder } from "./SourceOrder";

const MANY = 24; // a country has over 200 services; the search finds the rest

export function Streaming() {
  useLoad(meta);
  return (
    <Loaded from={meta} waiting={<div class="skeleton rows" />}>
      {(data) => (
        <>
          <Services meta={data()} />
          <section>
            <h2>{t("Where to look first")}</h2>
            <p class="muted">{t("The poster shows the first of these that has the title.")}</p>
            <SourceOrder sources={data().sources} />
          </section>
          <section>
            <h2>{t("Suggestions for you")}</h2>
            <Switch
              label={t("Let a language model choose")}
              hint={t("It sees your titles, ratings and moods, never notes or names.")}
              disabled={!data().llm}
              on={settings().ai !== false}
              onChange={(ai) => changeSettings({ ai })}
            />
            <Show when={data().llm && settings().ai}>
              <label class="switch">
                <span>
                  {t("Pick new ones every day at")}
                  <small class="muted">{t("Until then you'll see the last ones. If you want others sooner, there's a button on Start.")}</small>
                </span>
                <input class="input clock" type="time" required value={settings().ai_at} onChange={(e) => e.currentTarget.value && changeSettings({ ai_at: e.currentTarget.value })} />
              </label>
            </Show>
            <Show when={!data().llm}>
              <NoModel />
            </Show>
          </section>
        </>
      )}
    </Loaded>
  );
}

function Services(props: { meta: Meta }) {
  const [query, setQuery] = createSignal("");
  const chosen = () => settings().services;
  const before = untrack(chosen); // yours come first, but don't jump while you tick
  const shown = createMemo(() => {
    const q = query().trim().toLowerCase();
    const all = props.meta.providers;
    if (q) return all.filter((p) => p.name.toLowerCase().includes(q));
    return [...all.filter((p) => before.includes(p.id)), ...all.filter((p) => !before.includes(p.id))];
  });
  const toggle = (id: number, on: boolean) => changeSettings({ services: on ? [...chosen(), id] : chosen().filter((s) => s !== id) });

  return (
    <section>
      <h2>{t("Your streaming services")}</h2>
      <Show when={props.meta.providers.length} fallback={<p class="muted">{t("No services known for your country yet.")}</p>}>
        <input class="input" type="search" placeholder={t("Search services")} aria-label={t("Search services")} value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
        <ul class="services">
          <For each={shown().slice(0, MANY)}>
            {(p) => (
              <li>
                <label class="service">
                  <Show when={p.logo} fallback={<span class="logo" />}>
                    {(logo) => <img class="logo" src={imageUrl("w185", logo())} alt="" loading="lazy" />}
                  </Show>
                  <span>{known(p.name)}</span>
                  <input type="checkbox" checked={chosen().includes(p.id)} onChange={(e) => toggle(p.id, e.currentTarget.checked)} />
                </label>
              </li>
            )}
          </For>
        </ul>
        <Show when={!shown().length}>
          <p class="muted">{t("No service with this name.")}</p>
        </Show>
        <Show when={shown().length > MANY}>
          <p class="muted small">{t("{n} more, use the search.", { n: shown().length - MANY })}</p>
        </Show>
      </Show>
    </section>
  );
}
