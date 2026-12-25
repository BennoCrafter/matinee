// The artwork, blurred beyond recognition behind the page. It is blurred once, in a tiny picture that is only scaled up.
// Never with a CSS filter: Safari paints the page again for every click on a text (for "Look Up"), blurs at full size
// then, and stands still for more than a second. A scrim above it keeps the text readable on any poster.
import { createEffect, createMemo, For, Show } from "solid-js";
import type { Card } from "../lib/types";
import { imageUrl } from "../ui/Poster";

const SIZE = 160; // of the canvas; the circle is 120 wide, the rest is room for its soft edge

/** at: which part of the poster fills the circle, 0 is its top and 1 its bottom */
function drawBlurred(canvas: HTMLCanvasElement, image: HTMLImageElement, at: number) {
  let from = document.createElement("canvas");
  from.width = from.height = SIZE;
  const round = from.getContext("2d") as CanvasRenderingContext2D;
  round.arc(SIZE / 2, SIZE / 2, 60, 0, 2 * Math.PI);
  round.clip();
  const { naturalWidth: w, naturalHeight: h } = image;
  const side = Math.min(w, h);
  round.drawImage(image, (w - side) / 2, (h - side) * at, side, side, 20, 20, 120, 120);
  // halving and doubling it again smooths it; Safari has no blur for a canvas
  for (const size of [80, 40, 20, 10, 20, 40, 80, SIZE]) {
    const to = size === SIZE ? canvas : document.createElement("canvas");
    to.width = to.height = size;
    to.getContext("2d")?.drawImage(from, 0, 0, size, size);
    from = to;
  }
}

function Blob(props: { path: string; class: string; at: number }) {
  let canvas!: HTMLCanvasElement;
  createEffect(
    () => props.path,
    (path) => {
      const image = new Image();
      image.onload = () => drawBlurred(canvas, image, props.at);
      image.src = imageUrl("w185", path);
      return () => void (image.onload = null);
    },
  );
  return (
    <span class={props.class}>
      <canvas ref={canvas} width={SIZE} height={SIZE} />
    </span>
  );
}

export function Backdrop(props: { card: Card }) {
  const poster = createMemo(() => props.card.poster);
  return (
    <div class="backdrop" aria-hidden="true">
      <Show when={poster()}>
        {(path) => <For each={[{ class: "blob", at: 0.5 }, { class: "blob second", at: 0.8 }]}>{(blob) => <Blob path={path()} {...blob} />}</For>}
      </Show>
    </div>
  );
}
