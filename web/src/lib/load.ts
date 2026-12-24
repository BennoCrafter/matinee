// Data from the server that keeps its place on screen: a reload updates what changed and leaves the rest of the DOM,
// and with it focus and scroll position, alone.
import { createStore, onSettled, reconcile } from "solid-js";
import type { ApiError } from "./api";

type State<T> = { data: T | null; error: string };
type Row = { id?: string | number; n?: number; key?: string; source?: string; label?: string; type?: string; title?: { id: string } };

const keyOf = (row: Row) => row.id ?? row.n ?? row.key ?? (typeof row.title === "object" ? row.title.id : row.label && `${row.source} ${row.label} ${row.type}`);

const shown = new Set<{ reload: () => Promise<void> }>();

/** Asks again for everything on screen, after something was logged, listed or deleted. */
export const reloadShown = () => Promise.all([...shown].map((l) => l.reload()));

export function createLoad<T>(fetcher: () => Promise<T>) {
  const [state, setState] = createStore<State<T>>({ data: null, error: "" });
  let latest = 0;

  async function reload() {
    const mine = ++latest;
    let next: State<T>;
    try {
      next = { data: await fetcher(), error: "" };
    } catch (e) {
      next = { data: state.data, error: (e as ApiError).message };
      if (mine === latest) setState((s) => void (s.error = next.error));
      return;
    }
    if (mine === latest) setState((s) => reconcile(next, keyOf as (row: unknown) => unknown)(s));
  }

  const change = (fn: (data: T) => void) => setState((s) => void (s.data && fn(s.data as T)));
  const load = {
    get data() {
      return state.data;
    },
    get error() {
      return state.error;
    },
    reload,
    change,
    /** A change that is about to be saved and reloaded: an answer already on its way doesn't know it and is dropped. */
    foresee(fn: (data: T) => void) {
      latest++;
      change(fn);
    },
  };
  return load;
}

export type Load<T> = ReturnType<typeof createLoad<T>>;

/** Loads when the component appears and keeps it fresh while it is on screen. */
export function useLoad<T>(load: Load<T>) {
  onSettled(() => {
    shown.add(load as Load<unknown>);
    load.reload();
    return () => void shown.delete(load as Load<unknown>);
  });
  return load;
}
