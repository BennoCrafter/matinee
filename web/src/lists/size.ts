// How large the posters are, on this device.
import { createSignal, flush } from "solid-js";
import { transition } from "../lib/transition";

export const LARGEST = 3; // styles/lists.css has a rule for each

const stored = Number(localStorage.posters ?? 2);
const [size, setSize] = createSignal(stored >= 0 && stored <= LARGEST ? stored : 2);
export { size };

export function resize(by: number) {
  const next = Math.min(LARGEST, Math.max(0, size() + by));
  if (next === size()) return;
  localStorage.posters = next;
  // what was at the top of the screen stays there
  const anchor = [...document.querySelectorAll(".grid li")].find((li) => li.getBoundingClientRect().bottom > 0);
  const before = anchor?.getBoundingClientRect().top ?? 0;
  transition(null, null, () => {
    setSize(next);
    flush();
    if (anchor && before < 0) scrollBy(0, anchor.getBoundingClientRect().top - before);
  }, () => null);
}
