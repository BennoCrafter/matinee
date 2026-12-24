import { Show } from "solid-js";
import { known, t } from "../lib/i18n";
import type { Card } from "../lib/types";
import { imageUrl } from "./Poster";

/** In the corner of a poster, only when the title can be watched right now. */
export function OfferBadge(props: { card: Card }) {
  const offer = () => (props.card.watch?.mine ? props.card.watch : null);
  return (
    <Show when={offer()}>
      {(o) => (
        <span class="badge" title={known(o().label)}>
          <Show when={o().logo} fallback={known(o().label)}>
            {(logo) => <img src={imageUrl("w185", logo())} alt={t("Watch on {name}", { name: known(o().label) })} />}
          </Show>
        </span>
      )}
    </Show>
  );
}
