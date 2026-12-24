import { For, Show } from "solid-js";
import { Timeline } from "../diary/Timeline";
import { episodeCode, runtimeText } from "../lib/format";
import { known, t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import type { Card, Reason, UpNext } from "../lib/types";
import { InlineSearch } from "../search/InlineSearch";
import { home, logNext } from "../state/actions";
import { me, meta, settings } from "../state/session";
import { Tick } from "../ui/buttons";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { OfferBadge } from "../ui/OfferBadge";
import { Poster, TitleLink } from "../ui/Poster";

export function StartPage() {
  useLoad(home);
  useLoad(meta); // names of the custom fields in the diary
  const empty = () => !!home.data && !home.data.next.length && !home.data.recent.length;
  const heading = () => {
    if (empty()) return t("Hello, {name}", { name: me().name });
    return home.data?.next.length === 0 ? t("Start") : t("Up next");
  };
  return (
    <>
      <header class="page-top">
        <h1>{heading()}</h1>
        <a class="round phone-only" href="/settings" aria-label={t("Settings")}>
          <Icon name="gear" />
        </a>
      </header>
      <InlineSearch />
      <Loaded from={home} waiting={<Waiting />}>
        {(data) => (
          <Show when={!empty()} fallback={<Welcome />}>
            <div class="start">
              <div>
                <Show when={data().next.length}>
                  <ul class="shelf">
                    <For each={data().next}>{(next) => <Next next={next} />}</For>
                  </ul>
                </Show>
                <Show when={data().tonight.length}>
                  <section>
                    <h2>{t("Tonight")}</h2>
                    <ul class="tonight">
                      <For each={data().tonight}>{(pick) => <Pick card={pick.title} reason={pick.reason} />}</For>
                    </ul>
                  </section>
                </Show>
              </div>
              <section class="excerpt">
                <h2>
                  <a href="/diary">{t("Diary")}</a>
                </h2>
                <Show when={data().recent.length} fallback={<p class="muted">{t("Nothing logged yet. Search for something you watched.")}</p>}>
                  <Timeline entries={data().recent} />
                </Show>
              </section>
            </div>
          </Show>
        )}
      </Loaded>
    </>
  );
}

function Next(props: { next: UpNext }) {
  const code = () => episodeCode(props.next.season, props.next.episode);
  return (
    <li class="next">
      <TitleLink card={props.next.title}>
        <Poster card={props.next.title}>
          <OfferBadge card={props.next.title} />
        </Poster>
        <strong>{props.next.title.title}</strong>
        <span class="muted small">{[code(), props.next.episode_title].filter(Boolean).join(" · ")}</span>
        <Show when={props.next.left > 1}>
          <span class="muted small">{t("{n} episodes left", { n: props.next.left })}</span>
        </Show>
      </TitleLink>
      <Tick
        label={t("Log {title} {episode}", { title: props.next.title.title, episode: code() })}
        onTap={() => logNext(props.next.title.id, props.next.season, props.next.episode)}
      />
    </li>
  );
}

function reasonText(reason: Reason) {
  if (reason.type === "liked") return t("Because you liked {title}", { title: reason.title });
  return reason.type === "shared" ? t("On your shared list") : t("On your watchlist");
}

function Pick(props: { card: Card; reason: Reason }) {
  const facts = () => {
    const offer = props.card.watch;
    return [props.card.runtime && runtimeText(props.card.runtime), offer?.mine && known(offer.label)].filter(Boolean).join(" · ");
  };
  return (
    <li>
      <TitleLink card={props.card}>
        <Poster card={props.card} size="w185">
          <OfferBadge card={props.card} />
        </Poster>
        <span>
          <strong>{props.card.title}</strong>
          <span class="muted small">{reasonText(props.reason)}</span>
          <span class="muted small">{facts()}</span>
        </span>
      </TitleLink>
    </li>
  );
}

function Welcome() {
  return (
    <div class="welcome">
      <p>{t("Search for the last film or episode you watched and tap the check. That's your first diary entry.")}</p>
      <div class="actions">
        <Show when={!settings().services.length}>
          <a class="button quiet" href="/settings/streaming">
            {t("Choose your streaming services")}
          </a>
        </Show>
        <a class="button quiet" href="/settings/import">
          {t("Import from Letterboxd")}
        </a>
      </div>
    </div>
  );
}

function Waiting() {
  return (
    <div class="shelf" aria-busy="true">
      <div class="skeleton next" />
      <div class="skeleton next" />
      <div class="skeleton next" />
    </div>
  );
}
