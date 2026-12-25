import { For, Show } from "solid-js";
import { runtimeText } from "../lib/format";
import { known, t } from "../lib/i18n";
import type { Reason, Suggestion } from "../lib/types";
import { chooseTonight } from "../state/actions";
import { createBusy } from "../ui/buttons";
import { Icon } from "../ui/Icon";
import { OfferBadge } from "../ui/OfferBadge";
import { SavedBadge } from "../ui/SavedBadge";
import { Poster, TitleLink } from "../ui/Poster";

export function Tonight(props: { picks: Suggestion[]; canChoose: boolean }) {
  const { busy, run } = createBusy();
  return (
    <Show when={props.picks.length}>
      <section>
        <div class="tonight-top">
          <h2>{t("For you")}</h2>
          <Show when={props.canChoose}>
            <button type="button" class="round" title={t("Suggest others")} aria-label={t("Suggest others")} aria-disabled={busy() ? "true" : undefined} onClick={() => run(chooseTonight)}>
              <Show when={busy()} fallback={<Icon name="refresh" />}>
                <span class="spinner" />
              </Show>
            </button>
            <span class="muted small" role="status">
              {busy() ? t("Looking for others, this can take a minute") : ""}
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
            {t("They come from your lists and from titles like the ones you rated highly. Anything you've already seen or started is left out. What you can watch right away usually comes first.")}{" "}
            {props.picks.some((p) => p.reason.type === "text")
              ? t("A language model then picked from these, going by your ratings and moods. It never sees your notes or anyone's name.")
              : t("The mix changes a little every day.")}
          </p>
        </details>
      </section>
    </Show>
  );
}

function reasonText(reason: Reason) {
  if (reason.type === "text") return reason.text;
  if (reason.type === "liked") return t("Because you liked {title}", { title: reason.title });
  return reason.type === "list" ? t("On the list “{name}”", { name: reason.name }) : t("On your watchlist");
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
          <SavedBadge card={card()} />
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
