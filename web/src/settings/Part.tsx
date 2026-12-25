// One part of a settings page, with an address of its own: /settings/ai/chat scrolls to the part "chat".
import type { JSX } from "@solidjs/web";
import { createEffect } from "solid-js";
import { path } from "../lib/router";
import { calm } from "../lib/transition";

/** glide: when the page was already there */
export const showPart = (id: string, glide = false) =>
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: glide && !calm() ? "smooth" : "auto" })); // after the router's own scrolling

export function Part(props: { id: string; children: JSX.Element }) {
  let there = false;
  createEffect(
    () => path().split("/")[3] === props.id && props.id,
    (id) => {
      if (id) showPart(id, there);
      there = true;
    },
  );
  return <section id={props.id}>{props.children}</section>;
}
