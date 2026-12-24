import { Show } from "solid-js";
import { t } from "../lib/i18n";
import type { Card } from "../lib/types";
import { logCard } from "../state/actions";
import { SaveTick, Tick } from "./buttons";

/** Save and log, next to a title in a list. */
export function CardActions(props: { card: Card; onLog?: () => void }) {
  return (
    <>
      <SaveTick card={props.card} />
      <Show when={props.card.kind === "movie" || !props.card.seen} fallback={<span class="tick-space" />}>
        <Tick
          label={props.card.kind === "tv" ? t("Log the next episode of {title}", { title: props.card.title }) : t("Log {title}", { title: props.card.title })}
          onTap={async () => {
            props.onLog?.();
            await logCard(props.card);
          }}
        />
      </Show>
    </>
  );
}
