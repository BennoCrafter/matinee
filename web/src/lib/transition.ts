// View Transitions: the poster keeps its place while the page around it changes.
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let running: ViewTransition | null = null;

// While it runs, browsers send every click to <html>. Nobody should have to wait: end it and pass the click on.
document.addEventListener("click", (e) => {
  if (!running || e.target !== document.documentElement || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const pass = () => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("a, button")?.click();
  running.finished.then(pass, pass);
  running.skipTransition();
});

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
  running = run;
  const done = () => {
    if (target) target.style.viewTransitionName = "";
    if (running === run) running = null;
  };
  run.finished.then(done, done);
  run.ready.catch(() => {}); // skipped, for example in a hidden tab: the change itself still happened
}

export const afterPaint = (fn: () => void) => requestAnimationFrame(() => setTimeout(fn));
