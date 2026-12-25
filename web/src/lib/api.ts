// The server's JSON API, see docs/api.md.
import type { Account, Ai, AiJob, AiJobName, AiModel, Card, ChatAnswer, ChatMessage, ChatStep, DiaryPage, Entry, EntryEdit, Episode, Home, Import, List, Listed, Me, Meta, Plugin, Recap, Settings, Status, Title, Token, User, Year } from "./types";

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

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  const raw = body instanceof Blob;
  const response = await fetch(`/api/${path}`, {
    method,
    signal,
    body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? {} : { "Content-Type": raw ? (body.type === "image/jpeg" ? body.type : "application/zip") : "application/json" },
    keepalive: method !== "GET" && !raw && !signal, // a note typed right before closing the tab still arrives
  }).catch(() => {
    throw new ApiError("matinee can't be reached", 0);
  });
  if (response.ok) return response;
  const data = await response.json().catch(() => null);
  if (response.status === 401 && path !== "login") onSignedOut();
  throw new ApiError(data?.error || response.statusText || "Something went wrong", response.status, data ?? {});
}

const call = async <T>(...request: Parameters<typeof send>) => (await send(...request)).json().catch(() => null) as Promise<T>;

/** The JSON lines of an answer, as they arrive. */
export async function* lines(response: Response) {
  const reader = (response.body as ReadableStream<Uint8Array>).getReader(); // Safari can't loop over the stream itself
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    const parts = (rest + decoder.decode(value, { stream: !done })).split("\n");
    rest = done ? "" : (parts.pop() as string);
    for (const part of parts) if (part.trim()) yield JSON.parse(part);
    if (done) return;
  }
}

async function chat(messages: ChatMessage[], signal: AbortSignal, onStep: (step: ChatStep) => void): Promise<ChatAnswer> {
  const response = await send("POST", "chat", { messages }, signal);
  try {
    for await (const line of lines(response)) {
      if (line.type === "step") onStep(line);
      if (line.type === "answer") return line;
      if (line.type === "error") throw new ApiError(line.error, response.status);
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
  }
  throw new ApiError("The answer broke off", response.status);
}

const get = <T>(path: string, query: Record<string, string | number | undefined> = {}) => {
  const params = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]])));
  return call<T>("GET", params.size ? `${path}?${params}` : path);
};
const post = <T>(path: string, body: unknown = {}) => call<T>("POST", path, body);

/** Without a date it was today, null means nobody knows when. */
export type LogInput = EntryEdit & { title: string; season?: number; episode?: number; previous?: boolean };

export const api = {
  status: () => get<Status>("status"),
  setup: (name: string, password: string) => post("setup", { name, password }),
  login: (name: string, password: string) => post("login", { name, password }),
  logout: () => post("logout"),
  password: (old: string, next: string) => post("me/password", { old, new: next }),
  savePicture: (jpeg: Blob) => call<Me>("POST", "me/picture", jpeg),
  deletePicture: () => call<Me>("DELETE", "me/picture"),
  saveSettings: (patch: Partial<Settings>) => post<Me>("me/settings", patch),

  search: (q: string) => get<Card[]>("search", { q }),
  title: (id: string) => get<Title>(`titles/${id}`),
  season: (id: string, n: number) => get<Episode[]>(`titles/${id}/season/${n}`),
  rate: (id: string, rating: number | null, season?: number) => post<{ entry: Entry }>(`titles/${id}/rating`, { rating, season }),

  diary: (query: { before?: string; user?: number; month?: string }) => get<DiaryPage>("diary", query),
  year: (year: number, user?: number) => get<Year>(`diary/${year}`, { user }),
  recap: (year: number) => get<Recap>(`recap/${year}`),
  recapMusic: () => get<{ tracks: number }>("recap/music"),
  recapTrack: async (n: number) => (await send("GET", `recap/music/${n}`)).blob(),
  log: (input: LogInput) => post<{ entry: Entry; missed: number }>("log", input),
  editEntry: (id: number, patch: EntryEdit) => post<Entry>(`entries/${id}`, patch),
  deleteEntry: (id: number) => call("DELETE", `entries/${id}`),
  seen: (input: { title: string; season: number; episode?: number; seen: boolean; force?: boolean }) => post("seen", input),

  home: () => get<Home>("home"),
  chooseTonight: () => post<Home>("home/tonight", {}),
  chat,
  ai: () => get<Ai>("ai"),
  saveAi: (patch: { enabled?: boolean; timeout?: number; jobs?: Partial<Record<AiJobName, AiJob>> }) => post<Ai>("ai", patch),
  connectAi: (provider: { id?: string; url: string; key?: string }) => post<Ai>("ai/providers", provider),
  disconnectAi: (id: string) => call("DELETE", `ai/providers/${id}`),
  aiModels: (id: string) => get<AiModel[]>(`ai/providers/${id}/models`),
  testAi: () => post<{ text: string }>("ai/test"),
  watchlist: () => get<Listed[]>("watchlist"),
  bookmark: (title: string, on: boolean) => post("watchlist", { title, on }),
  lists: () => get<List[]>("lists"),
  list: (id: number) => get<List & { titles: Listed[] }>(`lists/${id}`),
  saveList: (id: number | undefined, change: { name: string; members: number[]; public: boolean }) => post<List>(id === undefined ? "lists" : `lists/${id}`, change),
  deleteList: (id: number) => call("DELETE", `lists/${id}`),
  putOnList: (id: number, title: string, on: boolean) => post(`lists/${id}/titles`, { title, on }),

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
