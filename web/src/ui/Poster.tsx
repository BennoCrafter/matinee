import type { JSX } from "@solidjs/web";
import { createSignal, Show } from "solid-js";
import { navigate } from "../lib/router";
import type { Card } from "../lib/types";
import { previews } from "../state/preview";

export const imageUrl = (size: "w185" | "w500" | "w1280", path: string) => `/img/${size}${path}`;

/** Without a picture, or when it can't be loaded, the title stands in for it. */
export function Poster(props: { card: Pick<Card, "id" | "title" | "poster">; size?: "w185" | "w500"; children?: JSX.Element }) {
  const [broken, setBroken] = createSignal(false);
  return (
    <span class="poster" data-poster={props.card.id}>
      <Show when={!broken() && props.card.poster} fallback={<span class="poster-name">{props.card.title}</span>}>
        {(path) => <img src={imageUrl(props.size ?? "w500", path())} alt="" decoding="async" onError={() => setBroken(true)} />}
      </Show>
      {props.children}
    </span>
  );
}

/** A link to the detail page. The card goes along, so the page has a poster and a title before its data arrives. */
export function TitleLink(props: { card: Card; class?: string; label?: string; onOpen?: () => void; children: JSX.Element }) {
  return (
    <a
      href={`/title/${props.card.id}`}
      class={props.class}
      aria-label={props.label}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        previews.set(props.card.id, props.card);
        const poster = e.currentTarget.querySelector("[data-poster]");
        props.onOpen?.();
        navigate(`/title/${props.card.id}`, poster);
      }}
    >
      {props.children}
    </a>
  );
}
