import { Show } from "solid-js";
import { t } from "../lib/i18n";
import type { Card } from "../lib/types";
import { logCard } from "../state/actions";
import { SaveTick, Tick } from "./buttons";

/** Save and log, next to a title in a list. */
export function CardActions(props: { card: Card; onLog?: () => void }) {
  const label = () => {
    const { kind, seen, title } = props.card;
    if (kind === "tv") return t("Log the next episode of {title}", { title });
    return seen ? t("Log {title} again", { title }) : t("Log {title}", { title });
  };
  return (
    <>
      <SaveTick card={props.card} />
      <Show when={props.card.kind === "movie" || !props.card.seen} fallback={<span class="tick-space" />}>
        <Tick
          label={label()}
          onTap={async () => {
            props.onLog?.();
            await logCard(props.card);
          }}
        />
      </Show>
    </>
  );
}
