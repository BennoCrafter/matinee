import { Show } from "solid-js";
import { t } from "../lib/i18n";
import type { Card } from "../lib/types";
import { Icon } from "./Icon";

/** In the other corner of a poster: this one is on my watchlist. */
export function SavedBadge(props: { card: Card }) {
  return (
    <Show when={props.card.listed}>
      <span class="saved-badge" role="img" aria-label={t("On your watchlist")} title={t("On your watchlist")}>
        <Icon name="save" />
      </span>
    </Show>
  );
}
