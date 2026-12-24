// View Transitions: the poster keeps its place while the page around it changes.
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs change, letting `from` glide to the element `to` finds afterwards. */
export function transition(from: HTMLElement | null | undefined, change: () => void, to: () => HTMLElement | null | undefined) {
  if (!document.startViewTransition || calm()) return change();
  let target: HTMLElement | null | undefined;
  if (from) from.style.viewTransitionName = "poster";
  const run = document.startViewTransition(() => {
    if (from) from.style.viewTransitionName = "";
    change();
    target = from ? to() : null;
    if (target) target.style.viewTransitionName = "poster";
  });
  const done = () => target && (target.style.viewTransitionName = "");
  run.finished.then(done, done);
  run.ready.catch(() => {}); // skipped, for example in a hidden tab: the change itself still happened
}

export const afterPaint = (fn: () => void) => requestAnimationFrame(() => setTimeout(fn));
