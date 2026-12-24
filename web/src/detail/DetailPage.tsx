// One title. The three layouts share every section and only differ in the top and the order.
import { Match, Show, Switch } from "solid-js";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { createLoad, type Load, useLoad } from "../lib/load";
import { back } from "../lib/router";
import type { Card, Title } from "../lib/types";
import { rate } from "../state/actions";
import { previews } from "../state/preview";
import { meta, settings } from "../state/session";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { Safe } from "../ui/Safe";
import { Backdrop } from "./Backdrop";
import { CompactHero, PosterHero, StageHero } from "./heroes";
import { Offers } from "./Offers";
import { Seasons } from "./Seasons";
import { Cast, Entries, Overview } from "./sections";

export type Rate = (rating: number | null, season?: number) => void;

export function DetailPage(props: { id: string }) {
  const load = useLoad(createLoad(() => api.title(props.id)));
  useLoad(meta); // names of the custom fields in the entries
  // on screen at once; the server's answer follows
  const onRate: Rate = (rating, season) => {
    load.foresee((d) => {
      const part = season === undefined ? d : d.seasons.find((s) => s.n === season);
      if (part) part.rating = rating;
    });
    rate(props.id, rating, season);
  };
  const card = (): Card | null => load.data ?? previews.get(props.id) ?? null;

  return (
    <div class="detail">
      <button type="button" class="round detail-back" aria-label={t("Back")} onClick={() => back()}>
        <Icon name="back" />
      </button>
      <Show when={card()}>
        {(c) => (
          <>
            <Backdrop card={c()} />
            <Hero card={c()} load={load} onRate={onRate} />
          </>
        )}
      </Show>
      <Loaded from={load} waiting={<div class="skeleton rows" />}>
        {(title) => <Sections title={title()} onRate={onRate} />}
      </Loaded>
    </div>
  );
}

function Hero(props: { card: Card; load: Load<Title>; onRate: Rate }) {
  return (
    <Switch>
      <Match when={settings().detail === "stage"}>
        <StageHero card={props.card} title={props.load.data} onRate={props.onRate} />
      </Match>
      <Match when={settings().detail === "compact"}>
        <CompactHero card={props.card} title={props.load.data} onRate={props.onRate} />
      </Match>
      <Match when={true}>
        <PosterHero card={props.card} title={props.load.data} onRate={props.onRate} />
      </Match>
    </Switch>
  );
}

function Sections(props: { title: Title; onRate: Rate }) {
  return (
    <Switch>
      <Match when={settings().detail === "stage"}>
        <Overview title={props.title} />
        <Safe>
          <Offers title={props.title} />
        </Safe>
        <Seasons title={props.title} onRate={props.onRate} />
        <Entries title={props.title} />
        <Cast title={props.title} />
      </Match>
      <Match when={settings().detail === "compact"}>
        <div class="columns">
          <div>
            <Entries title={props.title} />
            <Seasons title={props.title} onRate={props.onRate} />
            <Overview title={props.title} />
          </div>
          <div>
            <Safe>
              <Offers title={props.title} />
            </Safe>
            <Cast title={props.title} />
          </div>
        </div>
      </Match>
      <Match when={true}>
        <Safe>
          <Offers title={props.title} />
        </Safe>
        <Entries title={props.title} />
        <Seasons title={props.title} onRate={props.onRate} />
        <Overview title={props.title} />
        <Cast title={props.title} />
      </Match>
    </Switch>
  );
}
