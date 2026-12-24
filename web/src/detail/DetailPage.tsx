// One title. The three layouts share every section and only differ in the top and the order.
import { Match, Show, Switch } from "solid-js";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { createLoad, type Load, useLoad } from "../lib/load";
import { back } from "../lib/router";
import type { Card, Title } from "../lib/types";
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

export function DetailPage(props: { id: string }) {
  const load = useLoad(createLoad(() => api.title(props.id)));
  useLoad(meta); // names of the custom fields in the entries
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
            <Hero card={c()} load={load} />
          </>
        )}
      </Show>
      <Loaded from={load} waiting={<div class="skeleton rows" />}>
        {(title) => <Sections title={title()} />}
      </Loaded>
    </div>
  );
}

function Hero(props: { card: Card; load: Load<Title> }) {
  const rated = (rating: number | null) => props.load.change((d) => void (d.rating = rating));
  return (
    <Switch>
      <Match when={settings().detail === "stage"}>
        <StageHero card={props.card} title={props.load.data} onRate={rated} />
      </Match>
      <Match when={settings().detail === "compact"}>
        <CompactHero card={props.card} title={props.load.data} onRate={rated} />
      </Match>
      <Match when={true}>
        <PosterHero card={props.card} title={props.load.data} onRate={rated} />
      </Match>
    </Switch>
  );
}

function Sections(props: { title: Title }) {
  return (
    <Switch>
      <Match when={settings().detail === "stage"}>
        <Overview title={props.title} />
        <Safe>
          <Offers title={props.title} />
        </Safe>
        <Seasons title={props.title} />
        <Entries title={props.title} />
        <Cast title={props.title} />
      </Match>
      <Match when={settings().detail === "compact"}>
        <div class="columns">
          <div>
            <Entries title={props.title} />
            <Seasons title={props.title} />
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
        <Seasons title={props.title} />
        <Overview title={props.title} />
        <Cast title={props.title} />
      </Match>
    </Switch>
  );
}
