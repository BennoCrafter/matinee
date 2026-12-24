import { For, Show } from "solid-js";
import { runtimeText } from "../lib/format";
import { known, t } from "../lib/i18n";
import type { Reason, Suggestion } from "../lib/types";
import { OfferBadge } from "../ui/OfferBadge";
import { Poster, TitleLink } from "../ui/Poster";

export function Tonight(props: { picks: Suggestion[] }) {
  return (
    <Show when={props.picks.length}>
      <section>
        <h2>{t("Tonight")}</h2>
        <ul class="tonight">
          <For each={props.picks}>{(pick) => <PickRow pick={pick} />}</For>
        </ul>
      </section>
    </Show>
  );
}

function reasonText(reason: Reason) {
  if (reason.type === "text") return reason.text;
  if (reason.type === "liked") return t("Because you liked {title}", { title: reason.title });
  return reason.type === "shared" ? t("On your shared list") : t("On your watchlist");
}

function PickRow(props: { pick: Suggestion }) {
  const card = () => props.pick.title;
  const facts = () => {
    const { runtime, watch } = card();
    return [runtime && runtimeText(runtime), watch?.mine && known(watch.label)].filter(Boolean).join(" · ");
  };
  return (
    <li>
      <TitleLink card={card()}>
        <Poster card={card()} size="w185">
          <OfferBadge card={card()} />
        </Poster>
        <span>
          <strong>{card().title}</strong>
          <span class="muted small">{reasonText(props.pick.reason)}</span>
          <span class="muted small">{facts()}</span>
        </span>
      </TitleLink>
    </li>
  );
}
