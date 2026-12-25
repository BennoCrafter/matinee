// The shapes of docs/api.md.
export type Kind = "movie" | "tv";

export type Offer = {
  source: string;
  label: string;
  url: string | null;
  logo: string | null;
  mine: boolean;
  type: "library" | "stream" | "free" | "rent" | "buy" | "search";
};

export type Card = {
  id: string;
  kind: Kind;
  title: string;
  year: number | null;
  poster: string | null;
  runtime: number | null;
  genres: string[];
  watch: Offer | null;
  listed: boolean;
  lists: number[];
  seen: boolean;
};

export type Season = { n: number; name: string; episodes: number; aired: number; seen: number; rating: number | null };

export type Episode = {
  n: number;
  title: string;
  overview: string;
  air: string | null;
  runtime: number | null;
  still: string | null;
  aired: boolean;
  seen: boolean;
};

export type Title = Card & {
  original: string;
  tagline: string;
  overview: string;
  backdrop: string | null;
  /** youtube: the id of the video */
  trailer: { youtube: string; name: string; lang: string } | null;
  cast: { name: string; role: string; photo: string | null }[];
  rating: number | null;
  seasons: Season[];
  next: { season: number; episode: number; title: string } | null;
  offers: Offer[];
  entries: Entry[];
};

export type Entry = {
  id: number;
  title: Card;
  season: number | null;
  episode: number | null;
  episode_title: string | null;
  date: string | null;
  rating: number | null;
  moods: string[];
  note: string;
  tags: string[];
  fields: Record<string, string>;
  source: string;
};

export type EntryEdit = Partial<Pick<Entry, "date" | "rating" | "moods" | "note" | "tags" | "fields">>;

export type Mood = { emoji: string; label: string };

/** name: a palette of the server, it wins over color */
export type ThemeChoice = { name: string | null; mode: "auto" | "light" | "dark"; color: string | null };
export type Palette = { bg: string; card: string; fg: string; muted: string; line: string; control: string; accent: string; on_accent: string };
export type Theme = { name: string; label: string; light: Palette; dark: Palette };

export type Settings = {
  lang: "en" | "de";
  scale: "stars" | "ten";
  detail: "poster" | "stage" | "compact";
  theme: ThemeChoice;
  services: number[];
  watch: { source: string; on: boolean }[];
  moods: Mood[];
  public: boolean;
  jellyfin: string | null;
  ai: boolean;
  ai_at: string;
  chat: boolean;
  chat_diary: boolean;
  chat_available: boolean;
  chat_seen: boolean;
  chat_count: 3 | 5 | 8;
  chat_note: string;
  notify: Notify;
};

export type Notify = { episode: boolean; season: boolean; rating: boolean };
export type Account = { id: string; name: string };
export type Token = { id: number; name: string; created: string };

/** picture: a whole address */
export type User = { id: number; name: string; admin: boolean; picture: string | null };
export type Me = User & { settings: Settings };
export type Status = { version: string; setup: boolean; me: Me | null };

export type Reason = { type: "liked"; title: string } | { type: "list"; name: string } | { type: "listed" } | { type: "text"; text: string };
export type Suggestion = { title: Card; reason: Reason };
export type ChatMessage = { role: "user" | "assistant"; text: string; titles?: string[] };
/** One thing the chat does; the same id comes again when it is finished. */
export type ChatStep = {
  id: number;
  tool: string;
  text: string;
  state: "running" | "done" | "failed";
  detail: string;
  found: number | null;
  titles: Pick<Card, "id" | "title" | "year" | "poster">[];
  seconds: number;
};
export type ChatAnswer = { text: string; titles: { title: Card; reason: string }[]; model: string; seconds: number };
export type AiPreset = { name: string; label: string; url: string; needs_key: boolean; key_url: string | null; local: boolean };
/** removable: false for one from the server's environment */
export type AiProvider = { id: string; url: string; has_key: boolean; removable: boolean };
export type AiJobName = "chat" | "picks" | "embed";
export type AiJob = { provider: string; model: string };
export type AiModel = { name: string; size: string | null; chat: boolean; embed: boolean };
export type Ai = { enabled: boolean; timeout: number; presets: AiPreset[]; providers: AiProvider[]; jobs: Record<AiJobName, AiJob>; search: { known: number; total: number; building: boolean } };
export type UpNext = { title: Card; season: number; episode: number; episode_title: string; left: number };
export type Home = { next: UpNext[]; tonight: Suggestion[]; can_choose: boolean; recent: Entry[] };
export type Listed = { title: Card; added: string };
export type List = { id: number; name: string; public: boolean; mine: boolean; member: boolean; people: { id: number; name: string }[]; count: number; posters: string[] };
export type DiaryPage = { entries: Entry[]; next: string | null };

export type Year = { year: number; days: Record<string, number>; years: number[] };
type Dated = { title: Card; date: string };
export type Recap = {
  year: number;
  so_far: boolean;
  films: number;
  shows: number;
  episodes: number;
  minutes: number;
  months: number[];
  top: { title: Card; rating: number }[];
  genres: { name: string; count: number }[];
  moods: { emoji: string; count: number }[];
  /** favourite in the first and in the second half, null when it stayed the same */
  change: { genre: [string, string] | null; mood: [string, string] | null };
  busiest: { date: string; count: number; titles: Card[] } | null;
  streak: { days: number; from: string; to: string } | null;
  show: { title: Card; episodes: number; minutes: number } | null;
  longest: { title: Card; minutes: number } | null;
  first: Dated;
  last: Dated;
  people: { name: string; photo: string | null; titles: string[] }[];
  quote: (Dated & { text: string }) | null;
};

export type Source = { source: string; label: string; description: string; ready: boolean };
export type Provider = { id: number; name: string; logo: string | null };
export type Meta = {
  fields: { key: string; label: string; suggest: string[] }[];
  sources: Source[];
  providers: Provider[];
  region: string;
  themes: Theme[];
  notifier: boolean;
  llm: boolean;
};

export type Plugin = {
  ref: string;
  label: string;
  description: string;
  switchable: boolean;
  enabled: boolean;
  options: { key: string; label: string; hint: string; secret: boolean; value: string; set: boolean }[];
};

export type Import = {
  running: boolean;
  done: number;
  total: number;
  added: number;
  skipped: number;
  listed: number;
  missing: string[];
  error: string | null;
};
