// Escape closes what was opened last, and only that, wherever the focus is. Left to themselves browsers close
// several dialogs at once when they were opened without a tap in between, and nothing that isn't modal.
import { createEffect } from "solid-js";

const open: (() => void)[] = [];

document.addEventListener(
  "keydown",
  (e) => {
    const close = open.at(-1);
    if (e.key !== "Escape" || e.isComposing || !close) return;
    e.preventDefault(); // the browser would close the next one too
    e.stopPropagation();
    if (!e.repeat) close();
  },
  true,
);

/** Runs close on Escape as long as isOpen says so. */
export function closeOnEscape(isOpen: () => boolean, close: () => void) {
  createEffect(isOpen, (on) => {
    if (!on) return;
    open.push(close);
    return () => void open.splice(open.lastIndexOf(close), 1);
  });
}
