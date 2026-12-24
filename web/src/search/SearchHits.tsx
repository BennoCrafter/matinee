// The list below a search field: what's up next while the field is empty, then what was found.
import { For, Match, Show, Switch } from "solid-js";
import { episodeCode } from "../lib/format";
import { t } from "../lib/i18n";
import type { Card, UpNext } from "../lib/types";
import { home, logCard, logNext } from "../state/actions";
import { SaveTick, Tick } from "../ui/buttons";
import { Failed } from "../ui/Loaded";
import { Poster, TitleLink } from "../ui/Poster";
import type { Search } from "./search";

const upNext = (id: string) => home.data?.next.find((n) => n.title.id === id);
const nextLine = (n: UpNext) => t("Next: {episode}", { episode: `${episodeCode(n.season, n.episode)} · ${n.episode_title}` });

export function SearchHits(props: { search: Search; id: string; onLeave: () => void }) {
  const found = () => props.search.found();

  // up and down walk through the titles, up from the first one goes back to the field
  const onKeyDown = (e: KeyboardEvent & { currentTarget: HTMLElement }) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...e.currentTarget.querySelectorAll(".hit")];
    const at = rows.findIndex((row) => row.contains(document.activeElement));
    if (at < 0) return;
    e.preventDefault();
    const row = rows[at + (e.key === "ArrowDown" ? 1 : -1)];
    if (row) row.querySelector("a")?.focus();
    else if (e.key === "ArrowUp") document.getElementById(props.id)?.focus();
  };

  return (
    <div id={`${props.id}-hits`} class={["hits", { waiting: props.search.waiting() }]} onKeyDown={onKeyDown}>
      <Switch>
        <Match when={found()?.error}>{(error) => <Failed error={error()} retry={props.search.retry} />}</Match>
        <Match when={found()?.cards.length}>
          <ul>
            <For each={found()?.cards}>{(card) => <FoundRow card={card} onLeave={props.onLeave} />}</For>
          </ul>
        </Match>
        <Match when={found()}>
          <p class="muted">{t("Nothing found for “{q}”.", { q: found()?.q ?? "" })}</p>
        </Match>
        <Match when={props.search.text().trim()}>
          <p class="muted">{t("Searching…")}</p>
        </Match>
        <Match when={home.data?.next.length}>
          <h2>{t("Up next")}</h2>
          <ul>
            <For each={home.data?.next}>
              {(n) => (
                <li class="hit">
                  <HitLink card={n.title} line={`${episodeCode(n.season, n.episode)} · ${n.episode_title}`} onLeave={props.onLeave} />
                  <Tick
                    label={t("Log {title} {episode}", { title: n.title.title, episode: episodeCode(n.season, n.episode) })}
                    onTap={async () => {
                      props.onLeave();
                      await logNext(n.title.id, n.season, n.episode);
                    }}
                  />
                </li>
              )}
            </For>
          </ul>
        </Match>
        <Match when={true}>
          <p class="muted">{t("Type the name of a film or show.")}</p>
        </Match>
      </Switch>
      <p class="hidden" role="status">
        {found() && !props.search.waiting() ? t("Titles found: {n}", { n: found()?.cards.length ?? 0 }) : ""}
      </p>
    </div>
  );
}

function FoundRow(props: { card: Card; onLeave: () => void }) {
  const line = () => {
    const next = upNext(props.card.id);
    const kind = props.card.kind === "tv" ? t("Show") : t("Film");
    return [props.card.year, kind, props.card.seen && t("Seen"), next && nextLine(next)].filter(Boolean).join(" · ");
  };
  return (
    <li class="hit">
      <HitLink card={props.card} line={line()} onLeave={props.onLeave} />
      <SaveTick card={props.card} />
      <Show when={props.card.kind === "movie" || !props.card.seen} fallback={<span class="tick-space" />}>
        <Tick
          label={props.card.kind === "tv" ? t("Log the next episode of {title}", { title: props.card.title }) : t("Log {title}", { title: props.card.title })}
          onTap={async () => {
            props.onLeave();
            await logCard(props.card);
          }}
        />
      </Show>
    </li>
  );
}

function HitLink(props: { card: Card; line: string; onLeave: () => void }) {
  return (
    <TitleLink card={props.card} class="hit-link" onOpen={props.onLeave}>
      <Poster card={props.card} size="w185" />
      <span class="hit-text">
        <strong>{props.card.title}</strong>
        <small class="muted">{props.line}</small>
      </span>
    </TitleLink>
  );
}
