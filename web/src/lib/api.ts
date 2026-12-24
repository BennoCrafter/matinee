// The server's JSON API, see docs/api.md.
import type { Account, Card, DiaryPage, Entry, EntryEdit, Episode, Home, Import, Listed, Me, Meta, Suggestion, Plugin, Settings, Status, Title, Token, User } from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: { loses?: number } = {},
  ) {
    super(message);
  }
}

let onSignedOut = () => {};
/** Called when a request finds that the session has ended. */
export const whenSignedOut = (fn: () => void) => (onSignedOut = fn);

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const raw = body instanceof Blob;
  const response = await fetch(`/api/${path}`, {
    method,
    signal,
    body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? {} : { "Content-Type": raw ? "application/zip" : "application/json" },
    keepalive: method !== "GET" && !raw, // a note typed right before closing the tab still arrives
  }).catch(() => {
    throw new ApiError("matinee can't be reached", 0);
  });
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;
  if (response.status === 401 && path !== "login") onSignedOut();
  throw new ApiError(data?.error || response.statusText || "Something went wrong", response.status, data ?? {});
}

const get = <T>(path: string, query: Record<string, string | number | undefined> = {}) => {
  const params = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]])));
  return call<T>("GET", params.size ? `${path}?${params}` : path);
};
const post = <T>(path: string, body: unknown = {}) => call<T>("POST", path, body);

export type LogInput = { title: string; season?: number; episode?: number; date?: string; previous?: boolean };

export const api = {
  status: () => get<Status>("status"),
  setup: (name: string, password: string) => post("setup", { name, password }),
  login: (name: string, password: string) => post("login", { name, password }),
  logout: () => post("logout"),
  password: (old: string, next: string) => post("me/password", { old, new: next }),
  saveSettings: (patch: Partial<Settings>) => post<Me>("me/settings", patch),

  search: (q: string) => get<Card[]>("search", { q }),
  title: (id: string) => get<Title>(`titles/${id}`),
  season: (id: string, n: number) => get<Episode[]>(`titles/${id}/season/${n}`),
  rate: (id: string, rating: number | null, season?: number) => post(`titles/${id}/rating`, { rating, season }),

  diary: (query: { before?: string; user?: number; month?: string }) => get<DiaryPage>("diary", query),
  log: (input: LogInput) => post<{ entry: Entry; missed: number }>("log", input),
  editEntry: (id: number, patch: EntryEdit) => post<Entry>(`entries/${id}`, patch),
  deleteEntry: (id: number) => call("DELETE", `entries/${id}`),
  seen: (input: { title: string; season: number; episode?: number; seen: boolean; force?: boolean }) => post("seen", input),

  home: () => get<Home>("home"),
  tonight: (wish: string, signal: AbortSignal) => call<Suggestion[]>("GET", `tonight?${new URLSearchParams({ wish })}`, undefined, signal),
  watchlist: () => get<Listed[]>("watchlist"),
  list: (title: string, on: boolean, shared: boolean) => post("watchlist", { title, on, ...(shared ? { shared } : {}) }),

  meta: () => get<Meta>("meta"),
  plugins: () => get<Plugin[]>("plugins"),
  savePlugin: (ref: string, change: { enabled?: boolean; options?: Record<string, string> }) => post<Plugin[]>("plugins", { ref, ...change }),
  testPlugin: (ref: string, options: Record<string, string>) => post<{ text: string }>("plugins/test", { ref, options }),
  jellyfinAccounts: () => get<Account[]>("jellyfin/accounts"),
  tokens: () => get<Token[]>("tokens"),
  addToken: (name: string) => post<{ token: string; url: string }>("tokens", { name }),
  deleteToken: (id: number) => call<Token[]>("DELETE", `tokens/${id}`),
  users: () => get<(User & { public: boolean })[]>("users"),
  addUser: (name: string, password: string) => post("users", { name, password }),
  deleteUser: (id: number) => call("DELETE", `users/${id}`),

  startImport: (zip: Blob) => call<Import>("POST", "import/letterboxd", zip),
  import: () => get<Import | null>("import"),
};
