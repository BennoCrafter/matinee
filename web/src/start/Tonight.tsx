import { For, Show } from "solid-js";
import { runtimeText } from "../lib/format";
import { known, t } from "../lib/i18n";
import type { Reason, Suggestion } from "../lib/types";
import { chooseTonight } from "../state/actions";
import { createBusy } from "../ui/buttons";
import { Icon } from "../ui/Icon";
import { OfferBadge } from "../ui/OfferBadge";
import { Poster, TitleLink } from "../ui/Poster";

export function Tonight(props: { picks: Suggestion[]; canChoose: boolean }) {
  const { busy, run } = createBusy();
  return (
    <Show when={props.picks.length}>
      <section>
        <div class="tonight-top">
          <h2>{t("For you")}</h2>
          <Show when={props.canChoose}>
            <button type="button" class="round" title={t("Choose again")} aria-label={t("Choose again")} aria-disabled={busy() ? "true" : undefined} onClick={() => run(chooseTonight)}>
              <Show when={busy()} fallback={<Icon name="refresh" />}>
                <span class="spinner" />
              </Show>
            </button>
            <span class="muted small" role="status">
              {busy() ? t("Choosing, this can take a minute") : ""}
            </span>
          </Show>
        </div>
        <ul class={["tonight", { choosing: busy() }]}>
          <For each={props.picks}>{(pick) => <PickRow pick={pick} />}</For>
        </ul>
        <details class="more">
          <summary class="muted small">
            {t("How these are chosen")}
            <Icon name="down" />
          </summary>
          <p class="muted small">
            {t("They come from your watchlists and from titles similar to what you rated highly. What you have already seen or started is left out, and what you can watch right away usually comes first.")}{" "}
            {props.picks.some((p) => p.reason.type === "text")
              ? t("A language model made the final choice, going by your ratings and moods. It never sees your notes or names.")
              : t("A bit of chance changes the mix every day.")}
          </p>
        </details>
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
