import { For, Show } from "solid-js";
import { Timeline } from "../diary/Timeline";
import { episodeCode, today } from "../lib/format";
import { t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import type { UpNext } from "../lib/types";
import { InlineSearch } from "../search/InlineSearch";
import { home, logNext } from "../state/actions";
import { me, meta, settings } from "../state/session";
import { Avatar } from "../ui/Avatar";
import { Tick } from "../ui/buttons";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { OfferBadge } from "../ui/OfferBadge";
import { SavedBadge } from "../ui/SavedBadge";
import { imageUrl, Poster, TitleLink } from "../ui/Poster";
import { Tonight } from "./Tonight";

export function StartPage() {
  useLoad(home);
  useLoad(meta); // names of the custom fields in the diary
  const empty = () => !!home.data && !home.data.next.length && !home.data.recent.length;
  const heading = () => {
    if (empty()) return t("Hello, {name}", { name: me().name });
    return home.data?.next.length === 0 ? t("Start") : t("Up next");
  };
  const year = () => today().slice(0, 4);
  const covers = () => [...new Map((home.data?.recent ?? []).filter((e) => e.title.poster).map((e) => [e.title.id, e.title])).values()].slice(0, 3);
  const recap = () => today().slice(5, 7) === "12" && home.data?.recent.some((e) => e.date?.startsWith(year()));
  return (
    <>
      <header class="page-top">
        <h1>{heading()}</h1>
        <a class="round phone-only" href="/settings" aria-label={t("Settings")}>
          <Avatar person={me()} />
        </a>
      </header>
      <InlineSearch />
      <Show when={recap()}>
        <a class="recap-link" href={`/recap/${year()}`}>
          <span class="recap-text">
            <strong>{t("Your {year}", { year: year() })}</strong>
            {t("Everything you watched, as a story.")}
          </span>
          <span class="recap-fan" aria-hidden="true">
            <For each={covers()}>{(card) => <img src={imageUrl("w500", card.poster as string)} alt="" />}</For>
          </span>
          <span class="recap-play">
            <Icon name="play" />
          </span>
        </a>
      </Show>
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
                <Tonight picks={data().tonight} canChoose={data().can_choose} />
              </div>
              <section class="excerpt">
                <h2>
                  <a href="/diary">
                    {t("Diary")}
                    <Icon name="next" />
                  </a>
                </h2>
                <Show when={data().recent.length} fallback={<p class="muted">{t("Your diary is still empty. Search for something you've watched.")}</p>}>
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
          <SavedBadge card={props.next.title} />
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

function Welcome() {
  return (
    <div class="welcome">
      <p>{t("Search for the last film or episode you watched and tap the plus. That's your first diary entry.")}</p>
      <div class="actions">
        <Show when={!settings().services.length}>
          <a class="button quiet" href="/settings/streaming">
            {t("Choose your streaming services")}
          </a>
        </Show>
        <a class="button quiet" href="/settings/diary/import">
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
