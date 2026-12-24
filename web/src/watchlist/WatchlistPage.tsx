import { createSignal, For, Show } from "solid-js";
import { known, t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import type { Listed } from "../lib/types";
import { watchlist } from "../state/actions";
import { Icon } from "../ui/Icon";
import { Chip } from "../ui/Chip";
import { Loaded } from "../ui/Loaded";
import { OfferBadge } from "../ui/OfferBadge";
import { Poster, TitleLink } from "../ui/Poster";
import { LARGEST, resize, size } from "./size";
import { filterList, type Filters, noFilters } from "./filter";

// kept while you look at a title and come back
const [filters, setFilters] = createSignal<Filters>(noFilters);

export function WatchlistPage() {
  useLoad(watchlist);
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const kind = (k: Filters["kind"]) => set({ kind: filters().kind === k ? null : k });
  return (
    <>
      <header class="page-top">
        <h1>{t("Watchlist")}</h1>
        <div class="stepper" role="group" aria-label={t("Size of the posters")}>
          <button type="button" class="round" aria-label={t("Smaller posters")} aria-disabled={size() === 0 ? "true" : "false"} onClick={() => resize(-1)}>
            <Icon name="minus" />
          </button>
          <button type="button" class="round" aria-label={t("Larger posters")} aria-disabled={size() === LARGEST ? "true" : "false"} onClick={() => resize(1)}>
            <Icon name="plus" />
          </button>
        </div>
      </header>
      <div class="chips" role="group" aria-label={t("Filter")}>
        <Chip on={filters().kind === "movie"} onTap={() => kind("movie")} label={t("Films")} />
        <Chip on={filters().kind === "tv"} onTap={() => kind("tv")} label={t("Shows")} />
        <Chip on={filters().now} onTap={() => set({ now: !filters().now })} label={t("Watchable now")} />
        <Chip on={filters().shared} onTap={() => set({ shared: !filters().shared })} label={t("Shared")} />
      </div>
      <Loaded from={watchlist} waiting={<div class="skeleton rows" />}>
        {(all) => (
          <Show when={all().length} fallback={<p class="muted">{t("Your watchlist is empty. Search for a title and tap the bookmark.")}</p>}>
            <ul class={`grid size-${size()}`}>
              <For each={filterList(all(), filters())}>{(item) => <Item item={item} />}</For>
            </ul>
            <Show when={!filterList(all(), filters()).length}>
              <div class="failed">
                <p class="muted">{t("Nothing on the list fits these filters.")}</p>
                <button type="button" class="button quiet" onClick={() => setFilters(noFilters)}>
                  {t("Show all")}
                </button>
              </div>
            </Show>
          </Show>
        )}
      </Loaded>
    </>
  );
}

function Item(props: { item: Listed }) {
  const line = () => {
    const offer = props.item.title.watch;
    return [offer?.mine ? known(offer.label) : props.item.title.year, props.item.shared && t("Shared")].filter(Boolean).join(" · ");
  };
  return (
    <li>
      <TitleLink card={props.item.title} class="tile" label={size() === 0 ? props.item.title.title : undefined}>
        <Poster card={props.item.title}>
          <OfferBadge card={props.item.title} />
        </Poster>
        <Show when={size() > 0}>
          <strong>{props.item.title.title}</strong>
          <small class="muted">{line()}</small>
        </Show>
      </TitleLink>
    </li>
  );
}
