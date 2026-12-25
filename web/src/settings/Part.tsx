// One part of a settings page, with an address of its own: /settings/ai/chat scrolls to the part "chat".
import type { JSX } from "@solidjs/web";
import { createEffect } from "solid-js";
import { path } from "../lib/router";

export const showPart = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView()); // after the router's own scrolling

export function Part(props: { id: string; children: JSX.Element }) {
  createEffect(
    () => path().split("/")[3] === props.id && props.id,
    (id) => void (id && showPart(id)),
  );
  return <section id={props.id}>{props.children}</section>;
}
