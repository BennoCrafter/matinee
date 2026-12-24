import { Show } from "solid-js";
import { cardLine, episodeCode } from "../lib/format";
import { t } from "../lib/i18n";
import type { Card, Title } from "../lib/types";
import { logFilm, logNext, rate } from "../state/actions";
import { createBusy, ListButton } from "../ui/buttons";
import { Icon } from "../ui/Icon";
import { imageUrl, Poster } from "../ui/Poster";
import { RatingInput } from "../ui/Rating";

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
      <Show when={props.title?.tagline}>{(text) => <p class="tagline">{text()}</p>}</Show>
    </>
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
  const rateShow = (rating: number | null) => {
    props.onRate(rating);
    rate(props.card.id, rating);
  };
  return (
    <div class="hero-actions">
      <div class="actions">
        <Show when={film() || next()}>
          <button type="button" class={["button", { busy: busy() }]} onClick={() => run(log)}>
            <Icon name="check" />
            <Show when={next()} fallback={props.card.seen ? t("Watched again") : t("Watched")}>
              {(n) => <>{t("{episode} watched", { episode: episodeCode(n().season, n().episode) })}</>}
            </Show>
          </button>
        </Show>
        <ListButton card={props.card} shared={false} icon="save" label={t("Watchlist")} />
        <ListButton card={props.card} shared={true} icon="people" label={t("Shared")} />
      </div>
      <Show when={!film() && props.title}>
        {(title) => (
          <div class="hero-rating">
            <span class="muted small">{t("Your rating of the show")}</span>
            <RatingInput value={title().rating} onRate={rateShow} label={t("Your rating of the show")} />
          </div>
        )}
      </Show>
    </div>
  );
}
