import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { known, t } from "../lib/i18n";
import type { Listed } from "../lib/types";
import { Chip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { OfferBadge } from "../ui/OfferBadge";
import { Poster, TitleLink } from "../ui/Poster";
import { SavedBadge } from "../ui/SavedBadge";
import { filterList, type Filters, noFilters } from "./filter";
import { LARGEST, resize, size } from "./size";

// kept by list while you look at a title and come back
const [filters, setFilters] = createSignal<Record<string, Filters>>({});

/** The titles of a list as posters, with filters. */
export function TitleGrid(props: { place: string; items: Listed[]; empty: JSX.Element }) {
  const mine = () => filters()[props.place] ?? noFilters;
  const set = (patch: Partial<Filters>) => setFilters((all) => ({ ...all, [props.place]: { ...(all[props.place] ?? noFilters), ...patch } }));
  const kind = (k: Filters["kind"]) => set({ kind: mine().kind === k ? null : k });
  const shown = () => filterList(props.items, mine());
  return (
    <Show when={props.items.length} fallback={<p class="muted">{props.empty}</p>}>
      <div class="chips" role="group" aria-label={t("Filter")}>
        <Chip on={mine().kind === "movie"} onTap={() => kind("movie")} label={t("Films")} />
        <Chip on={mine().kind === "tv"} onTap={() => kind("tv")} label={t("Shows")} />
        <Chip on={mine().now} onTap={() => set({ now: !mine().now })} label={t("Watchable now")} />
      </div>
      <ul class={`grid size-${size()}`}>
        <For each={shown()}>{(item) => <Item item={item} watchlist={props.place === "watchlist"} />}</For>
      </ul>
      <Show when={!shown().length}>
        <div class="failed">
          <p class="muted">{t("Nothing on the list fits these filters.")}</p>
          <button type="button" class="button quiet" onClick={() => set(noFilters)}>
            {t("Show all")}
          </button>
        </div>
      </Show>
    </Show>
  );
}

function Item(props: { item: Listed; watchlist: boolean }) {
  const line = () => {
    const offer = props.item.title.watch;
    return offer?.mine ? known(offer.label) : props.item.title.year;
  };
  return (
    <li>
      <TitleLink card={props.item.title} class="tile" label={size() === 0 ? props.item.title.title : undefined}>
        <Poster card={props.item.title}>
          <OfferBadge card={props.item.title} />
          <Show when={!props.watchlist}>
            <SavedBadge card={props.item.title} />
          </Show>
        </Poster>
        <Show when={size() > 0}>
          <strong>{props.item.title.title}</strong>
          <small class="muted">{line()}</small>
        </Show>
      </TitleLink>
    </li>
  );
}

export function PosterSize() {
  return (
    <div class="stepper" role="group" aria-label={t("Size of the posters")}>
      <button type="button" class="round" aria-label={t("Smaller posters")} aria-disabled={size() === 0 ? "true" : "false"} onClick={() => resize(-1)}>
        <Icon name="minus" />
      </button>
      <button type="button" class="round" aria-label={t("Larger posters")} aria-disabled={size() === LARGEST ? "true" : "false"} onClick={() => resize(1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}
