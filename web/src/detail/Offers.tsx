import { For, Show } from "solid-js";
import { offerNote } from "../lib/format";
import { known, t } from "../lib/i18n";
import type { Offer, Title } from "../lib/types";
import { Icon } from "../ui/Icon";
import { imageUrl } from "../ui/Poster";

const FEW = 3;

export function Offers(props: { title: Title }) {
  const best = () => props.title.offers.find((o) => o.mine);
  const search = () => props.title.offers.filter((o) => o.type === "search"); // always in sight, never folded away
  const others = () => props.title.offers.filter((o) => o !== best() && o.type !== "search");
  return (
    <section>
      <h2>{t("Where to watch")}</h2>
      <Show when={props.title.offers.length} fallback={<p class="muted">{t("No service offers it right now.")}</p>}>
        <div class="offers">
          <Show when={best()}>{(offer) => <OfferRow offer={offer()} best />}</Show>
          <For each={others().slice(0, FEW)}>{(offer) => <OfferRow offer={offer} />}</For>
          <For each={search()}>{(offer) => <OfferRow offer={offer} />}</For>
        </div>
        <Show when={others().length > FEW}>
          <details class="more">
            <summary>
              {t("{n} more", { n: others().length - FEW })}
              <Icon name="down" />
            </summary>
            <div class="offers">
              <For each={others().slice(FEW)}>{(offer) => <OfferRow offer={offer} />}</For>
            </div>
          </details>
        </Show>
      </Show>
    </section>
  );
}

function OfferRow(props: { offer: Offer; best?: boolean }) {
  const link = () => (/^https?:/.test(props.offer.url ?? "") ? props.offer.url : null);
  const inside = () => (
    <>
      <Show when={props.offer.logo} fallback={<span class="logo" />}>
        {(logo) => <img class="logo" src={imageUrl("w185", logo())} alt="" loading="lazy" />}
      </Show>
      <span>
        <strong>{props.best ? t("Watch on {name}", { name: known(props.offer.label) }) : known(props.offer.label)}</strong>
        <small class="muted">{offerNote(props.offer)}</small>
      </span>
    </>
  );
  return (
    <Show when={link()} fallback={<div class={["offer", { best: !!props.best }]}>{inside()}</div>}>
      {(url) => (
        <a class={["offer", { best: !!props.best }]} href={url()} target="_blank" rel="noreferrer">
          {inside()}
          <Icon name="open" />
        </a>
      )}
    </Show>
  );
}
