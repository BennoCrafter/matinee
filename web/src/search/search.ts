// What was typed and what was found, for the field on Start and for the overlay.
import { createSignal, flush } from "solid-js";
import { api } from "../lib/api";
import { path } from "../lib/router";
import type { Card } from "../lib/types";

export function createSearch() {
  const [text, setText] = createSignal("");
  const [found, setFound] = createSignal<{ q: string; cards: Card[]; error: string } | null>(null);
  let timer: ReturnType<typeof setTimeout>;
  let latest = 0;

  async function ask(q: string) {
    const mine = ++latest;
    const answer = await api.search(q).then(
      (cards) => ({ q, cards, error: "" }),
      (e: Error) => ({ q, cards: [], error: e.message }),
    );
    if (mine === latest) setFound(answer);
  }

  function type(value: string) {
    setText(value);
    clearTimeout(timer);
    latest++;
    const q = value.trim();
    if (q) timer = setTimeout(ask, 250, q);
    else setFound(null);
  }

  return { text, found, type, retry: () => ask(text().trim()), waiting: () => text().trim() !== (found()?.q ?? "") };
}

export type Search = ReturnType<typeof createSearch>;

export const [overlay, setOverlay] = createSignal(false);

/** Flushed, because phones only show the keyboard when the focus moves during the tap. */
export function openOverlay() {
  setOverlay(true);
  flush();
}

/** Cmd+K and the sidebar: Start has its own field, every other page gets the overlay. */
export function startSearch() {
  const field = path() === "/" ? document.querySelector<HTMLInputElement>("#search-start") : null;
  if (field) field.focus();
  else openOverlay();
}
