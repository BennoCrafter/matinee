import { createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import { formatDate, runtimeText, today } from "../lib/format";
import { t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { Episode, Season, Title } from "../lib/types";
import { commentEpisode, logEpisode, logWhole, setSeen } from "../state/actions";
import { createBusy, Tick } from "../ui/buttons";
import type { Rate } from "./DetailPage";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { RatingInput } from "../ui/Rating";

export function Seasons(props: { title: Title; onRate: Rate }) {
  // specials are season 0 and come last
  const seasons = () => [...props.title.seasons].sort((a, b) => (a.n || Infinity) - (b.n || Infinity));
  // the season to go on with, or the newest one; seen episodes move it, so a tap pins it (see pin)
  const suggested = () => props.title.next?.season ?? seasons().findLast((s) => s.n > 0 && s.aired)?.n ?? seasons()[0]?.n;
  const [picked, setPicked] = createSignal<number | null>(null);
  const current = () => seasons().find((s) => s.n === (picked() ?? suggested()));

  return (
    <Show when={props.title.seasons.length}>
      <section>
        <h2>{t("Episodes")}</h2>
        <Show when={seasons().length > 1}>
          <div class="chips scroll" role="group" aria-label={t("Season")}>
            <For each={seasons()}>
              {(s) => (
                <button type="button" class="chip" aria-pressed={s.n === current()?.n ? "true" : "false"} onClick={() => setPicked(s.n)}>
                  {s.name}
                  <Show when={s.aired && s.seen >= s.aired}>
                    <Icon name="check" />
                  </Show>
                </button>
              )}
            </For>
          </div>
        </Show>
        <Show keyed when={current()}>
          {(season) => <SeasonPanel title={props.title} season={season} onRate={props.onRate} pin={() => setPicked(season.n)} />}
        </Show>
      </section>
    </Show>
  );
}

/** pin: keeps this season open although its last episode was just logged */
function SeasonPanel(props: { title: Title; season: Season; onRate: Rate; pin: () => void }) {
  const load = useLoad(createLoad(() => api.season(props.title.id, props.season.n)));
  const { busy, run } = createBusy();
  const complete = () => props.season.seen >= props.season.aired;

  const tap = (episode: Episode) => {
    props.pin();
    if (episode.seen) return setSeen(props.title.id, false, props.season.n, episode.n);
    return logEpisode(props.title.id, props.title.seasons, load.data ?? [], props.season.n, episode.n);
  };
  const comment = (episode: Episode) => {
    props.pin();
    commentEpisode(props.title, props.season.n, episode);
  };
  const tapAll = () => {
    props.pin();
    return setSeen(props.title.id, !complete(), props.season.n);
  };

  return (
    <div class="card season">
      <header>
        <div>
          <h3>{props.season.name}</h3>
          <span class="muted small">{t("{seen} of {all} seen", { seen: props.season.seen, all: props.season.episodes })}</span>
        </div>
        <RatingInput
          value={props.season.rating}
          onRate={(rating) => props.onRate(rating, props.season.n)}
          label={t("Your rating of {season}", { season: props.season.name })}
        />
        <Show when={props.season.aired}>
          <button type="button" class={["button", "quiet", { busy: busy() }]} onClick={() => run(tapAll)}>
            {complete() ? t("Mark all as unseen") : t("Mark all as seen")}
          </button>
          <Tick
            label={props.season.n ? t("Log season {n}", { n: props.season.n }) : t("Log the specials")}
            onTap={async () => {
              props.pin();
              logWhole(props.title, props.season.n);
            }}
          />
        </Show>
      </header>
      <Loaded from={load} waiting={<div class="skeleton rows" />}>
        {(episodes) => (
          <ol>
            <For each={episodes()}>{(e) => <EpisodeRow episode={e} onTap={() => tap(e)} onComment={() => comment(e)} />}</For>
          </ol>
        )}
      </Loaded>
    </div>
  );
}

function EpisodeRow(props: { episode: Episode; onTap: () => Promise<unknown>; onComment: () => void }) {
  const facts = () => {
    const { air, runtime } = props.episode;
    return [air && formatDate(air, { day: "numeric", month: "long", year: "numeric" }), runtime && runtimeText(runtime)].filter(Boolean).join(" · ");
  };
  const airs = () => {
    const { air, aired } = props.episode;
    if (aired) return "";
    if (!air) return t("No date yet");
    const year = air.slice(0, 4) === today().slice(0, 4) ? undefined : "numeric";
    return t("From {date}", { date: formatDate(air, { day: "numeric", month: "long", year }) });
  };
  return (
    <li class="episode">
      <details>
        <summary>
          <b class="muted">{props.episode.n}</b>
          <span>
            {props.episode.title}
            <Show when={airs()}>{(text) => <small class="muted">{text()}</small>}</Show>
          </span>
        </summary>
        <p class="small muted">{facts()}</p>
        <p class="small">{props.episode.overview || t("No description yet.")}</p>
        <Show when={props.episode.aired}>
          <button type="button" class="button text" onClick={props.onComment}>
            {t("Rate or comment")}
          </button>
        </Show>
      </details>
      <Show when={props.episode.aired}>
        <Tick label={t("Episode {n}, {title}: seen", { n: props.episode.n, title: props.episode.title })} on={props.episode.seen} onTap={props.onTap} />
      </Show>
    </li>
  );
}
