// The artwork, blurred beyond recognition behind the page. The blur runs once on a tiny element, scaling it is only
// compositing. It stands still: moving it makes some browsers blur again for every frame. A scrim above it keeps the text readable on any poster.
import { createMemo, For, Show } from "solid-js";
import type { Card } from "../lib/types";
import { imageUrl } from "../ui/Poster";

export function Backdrop(props: { card: Card }) {
  const poster = createMemo(() => props.card.poster);
  return (
    <div class="backdrop" aria-hidden="true">
      <Show when={poster()}>
        {(path) => (
          <For each={["blob", "blob second"]}>
            {(name) => (
              <span class={name}>
                <img src={imageUrl("w185", path())} alt="" />
              </span>
            )}
          </For>
        )}
      </Show>
    </div>
  );
}
