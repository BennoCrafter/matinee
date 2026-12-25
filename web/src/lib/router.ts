// A small history router. Links are plain <a href>; a click handler on the document turns them into navigation.
import { createSignal, flush } from "solid-js";
import { afterPaint, transition } from "./transition";

const [path, setPath] = createSignal(location.pathname);
export { path };

/** The poster that glides: its title id, while a page change is running. */
let gliding: string | null = null;

const posterOf = (id: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-poster="${CSS.escape(id)}"]`)].find((el) => {
    const box = el.getBoundingClientRect();
    return box.width && box.bottom > 0 && box.top < innerHeight;
  });

/** Pages lie in levels: Start and the lists side by side, a title or a section deeper. */
const depth = (p: string) => p.split("/").filter(Boolean).slice(0, 2).length || 1;
const settingsSection = (p: string) => p.match(/^\/settings\/\w+/)?.[0];

function show(next: string, scroll: number, animate: boolean, from?: Element | null) {
  const way = Math.sign(depth(next) - depth(path()));
  gliding = titleId(next) ?? titleId(path());
  const swap = () => {
    setPath(next);
    flush();
    window.scrollTo(0, scroll);
    document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
  };
  if (!animate) return swap();
  const start = (from as HTMLElement | null) ?? (gliding ? posterOf(gliding) : null);
  transition(way > 0 ? "deeper" : way < 0 ? "back" : "beside", start, swap, () => (gliding ? posterOf(gliding) : null));
}

const remember = () => history.replaceState({ ...history.state, scroll: scrollY }, "");

/** from: the poster that was tapped, when the page has the same one several times */
export function navigate(to: string, from?: Element | null) {
  if (to === path()) return void window.scrollTo({ top: 0, behavior: "smooth" });
  remember();
  history.pushState({ inside: true }, "", to);
  // another part of the same settings: the page stays and scrolls there itself
  if (settingsSection(to) && settingsSection(to) === settingsSection(path())) return void setPath(to);
  show(to, 0, true, from);
}

export function back(fallback = "/") {
  if (history.state?.inside) history.back();
  else navigate(fallback);
}

export const titleId = (p: string) => p.match(/^\/title\/((?:movie|tv)-\d+)$/)?.[1] ?? null;

export function startRouter() {
  history.scrollRestoration = "manual";
  addEventListener("popstate", (e) => {
    const scroll = e.state?.scroll ?? 0;
    // Safari's swipe back already animates the page
    show(location.pathname, scroll, !e.hasUAVisualTransition);
    afterPaint(() => scrollY < scroll && window.scrollTo(0, scroll));
  });
  // popstate comes after the entry has changed, so the position has to be stored while scrolling
  addEventListener("scrollend", remember);
  document.addEventListener("click", (e) => {
    const link = (e.target as Element).closest("a");
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (link.origin !== location.origin || link.target) return;
    e.preventDefault();
    navigate(link.pathname);
  });
}
