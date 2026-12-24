// Collects small changes and sends them together, one request at a time, so an older answer never wins.
import { createSignal } from "solid-js";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export function createAutosave<T extends object>(send: (patch: Partial<T>) => Promise<unknown>) {
  const [status, setStatus] = createSignal<SaveStatus>("idle");
  const [error, setError] = createSignal("");
  let pending: Partial<T> = {};
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function run() {
    while (Object.keys(pending).length) {
      const patch = pending;
      pending = {};
      setStatus("saving");
      try {
        await send(patch);
      } catch (e) {
        pending = { ...patch, ...pending }; // kept for the next try
        setError((e as Error).message);
        setStatus("error");
        return;
      }
    }
    setStatus("saved");
  }

  /** Sends what is waiting; resolves when everything is stored or failed. */
  function flush() {
    clearTimeout(timer);
    if (Object.keys(pending).length) running ??= run().finally(() => (running = null));
    return running ?? Promise.resolve();
  }

  function change(patch: Partial<T>, wait = 0) {
    pending = { ...pending, ...patch };
    clearTimeout(timer);
    if (wait) timer = setTimeout(flush, wait);
    else flush();
  }

  globalThis.addEventListener?.("pagehide", flush); // the tab closes while the last word still waits

  function reset() {
    clearTimeout(timer);
    pending = {};
    setStatus("idle");
  }

  return { status, error, change, flush, reset };
}
