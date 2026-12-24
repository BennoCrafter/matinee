import { Show } from "solid-js";
import { hasUnseen } from "../lib/diary";
import { cardLine, episodeCode, formatDate, partName } from "../lib/format";
import { t } from "../lib/i18n";
import type { Card, Title } from "../lib/types";
import { logFilm, logNext, logWhole } from "../state/actions";
import { createBusy, ListButton } from "../ui/buttons";
import { Icon } from "../ui/Icon";
import { imageUrl, Poster } from "../ui/Poster";
import { Rating, RatingInput } from "../ui/Rating";
import { Trailer } from "./Trailer";

/** title: null while the page still shows what the list already knew */
type Props = { card: Card; title: Title | null; onRate: (rating: number | null) => void };

export function PosterHero(props: Props) {
  return (
    <header class="hero hero-poster">
      <Poster card={props.card} />
      <div>
        <Heading {...props} />
        <Actions {...props} />
      </div>
    </header>
  );
}

export function StageHero(props: Props) {
  return (
    <header class="hero hero-stage">
      <div class="stage" data-poster={props.card.id}>
        <Show when={props.card.poster}>{(path) => <img class="stage-tall" src={imageUrl("w500", path())} alt="" />}</Show>
        <Show when={props.title?.backdrop ?? props.card.poster}>{(path) => <img class="stage-wide" src={imageUrl("w1280", path())} alt="" />}</Show>
      </div>
      <Heading {...props} />
      <Actions {...props} />
    </header>
  );
}

export function CompactHero(props: Props) {
  return (
    <header class="hero hero-compact">
      <Poster card={props.card} />
      <div>
        <Heading {...props} />
      </div>
      <Actions {...props} />
    </header>
  );
}

function Heading(props: Props) {
  return (
    <>
      <h1>{props.card.title}</h1>
      <p class="muted">{cardLine(props.card)}</p>
      <SeenLine {...props} />
      <Show when={props.title?.tagline}>{(text) => <p class="tagline">{text()}</p>}</Show>
    </>
  );
}

/** What is already in the diary: a state, so it never looks like a button. */
function SeenLine(props: Props) {
  const film = () => props.card.kind === "movie";
  const entries = () => props.title?.entries ?? []; // newest first, undated last
  const text = () => {
    const last = entries()[0];
    const date = last?.date && formatDate(last.date, { day: "numeric", month: "short", year: "numeric" });
    const unseen = (season: number | null) => hasUnseen(props.title?.seasons ?? [], season);
    if (props.card.seen && !unseen(null)) return date ? t("Seen on {date}", { date }) : t("Seen");
    if (film() || !last) return "";
    const episode = last.season !== null && last.episode !== null;
    const what = episode ? episodeCode(last.season as number, last.episode as number) : partName(last.season);
    // rated halfway through: in the diary, but not all of it seen
    if (!episode && unseen(last.season)) return date ? t("{what} logged on {date}", { what, date }) : t("{what} logged", { what });
    return date ? t("{what} seen on {date}", { what, date }) : t("{what} seen", { what });
  };
  const rating = () => (film() ? entries().find((e) => e.rating)?.rating : null); // a show has its stars below
  return (
    <Show when={text()}>
      <p class="seen-line">
        <span>
          <Icon name="check" />
          {text()}
        </span>
        <Show when={film() && entries().length > 1}>
          <span class="muted">{t("{n} times", { n: entries().length })}</span>
        </Show>
        <Show when={rating()}>{(value) => <Rating value={value()} />}</Show>
      </p>
    </Show>
  );
}

function Actions(props: Props) {
  const { busy, run } = createBusy();
  const next = () => props.title?.next;
  const film = () => props.card.kind === "movie";
  const log = async () => {
    const n = next();
    if (film()) await logFilm(props.card.id);
    else if (n) await logNext(props.card.id, n.season, n.episode);
  };
  const whole = createBusy();
  return (
    <div class="hero-actions">
      <div class="actions">
        <Show when={film() || next()}>
          <button type="button" class={["button", { quiet: film() && props.card.seen, busy: busy() }]} onClick={() => run(log)}>
            <Icon name="plus" />
            <Show when={next()} fallback={props.card.seen ? t("Log again") : t("Log")}>
              {(n) => <>{t("Log {episode}", { episode: episodeCode(n().season, n().episode) })}</>}
            </Show>
          </button>
        </Show>
        <ListButton card={props.card} shared={false} icon="save" label={t("Watchlist")} />
        <ListButton card={props.card} shared={true} icon="people" label={t("Shared")} />
        <Show when={props.title?.trailer}>{(trailer) => <Trailer trailer={trailer()} />}</Show>
      </div>
      <Show when={!film() && props.title}>
        {(title) => (
          <div class="hero-rating">
            <span class="muted small">{t("Your rating of the show")}</span>
            <RatingInput value={title().rating} onRate={(rating) => props.onRate(rating)} label={t("Your rating of the show")} />
            <button type="button" class={["button", "text", { busy: whole.busy() }]} onClick={() => whole.run(() => logWhole(title()))}>
              <Icon name="plus" />
              {t("Log the whole show")}
            </button>
          </div>
        )}
      </Show>
    </div>
  );
}
