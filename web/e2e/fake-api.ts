// docs/api.md in memory, with invented titles. The dev server (FAKE=1) and the Playwright tests answer from here.
import themes from "./themes.json" with { type: "json" };
import type { Ai, AiModel, Card, Entry, Episode, Import, List, Listed, Me, Offer, Plugin, Recap, Season, Settings, Title } from "../src/lib/types";

/** lines: JSON lines that arrive one after the other */
export type Answer = { status: number; body?: unknown; lines?: unknown[] };
type Seed = { id: string; title: string; year: number; runtime: number | null; genres: string[]; overview: string; offers: Offer[]; seasons?: { name: string; n: number; titles: string[]; aired: number }[]; poster?: null };

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const offer = (label: string, type: Offer["type"], mine: boolean, url: string | null = "https://example.com/watch"): Offer => ({
  source: type === "library" ? "jellyfin" : type === "search" ? "magpie" : "streaming",
  label,
  type,
  mine,
  url,
  logo: type === "library" || type === "search" ? null : `/logo-${label.toLowerCase().replace(/\W/g, "")}.svg`,
});
const magpie = offer("Search in magpie", "search", false);

const TITLES: Seed[] = [
  {
    id: "tv-1", title: "The Lighthouse Shift", year: 2024, runtime: 48, genres: ["Drama", "Mystery"],
    overview: "Two keepers share a lamp and a secret. Every night one of them writes down what the other one says in his sleep.",
    offers: [offer("Flimmer", "stream", true), offer("Kinotheke", "rent", false), offer("Kinotheke", "buy", false), offer("Videopalast", "rent", false), offer("Videopalast", "buy", false), offer("Nordlicht+", "stream", false), magpie],
    seasons: [
      { n: 0, name: "Extras", titles: ["Making of", "The Lamp"], aired: 2 },
      { n: 1, name: "Season 1", titles: ["Fog", "Second Lamp", "The Logbook", "Salt", "Relief"], aired: 5 },
      { n: 2, name: "Season 2", titles: ["Low Tide", "A Visitor", "Signals", "Dark Glass", "The Inspector", "Storm Watch"], aired: 4 },
    ],
  },
  {
    id: "tv-2", title: "Kitchen Nights", year: 2023, runtime: 31, genres: ["Comedy"], overview: "A tiny restaurant, eleven seats and one very loud family.",
    offers: [offer("Jellyfin", "library", true)], seasons: [{ n: 1, name: "Season 1", titles: ["Mise en Place", "Too Much Salt", "Family Meal"], aired: 3 }],
  },
  { id: "tv-3", title: "Postcards from Orbit", year: 2021, runtime: 55, genres: ["Science Fiction"], overview: "A mail carrier on a space station.", offers: [], seasons: [{ n: 1, name: "Season 1", titles: ["Stamp", "Return to Sender"], aired: 2 }] },
  { id: "movie-10", title: "A Quiet Harbour", year: 2022, runtime: 104, genres: ["Drama", "Romance"], overview: "Two people wait for the same ferry for a week.", offers: [offer("Flimmer", "stream", true)] },
  { id: "movie-11", title: "Marzipan Heist", year: 2019, runtime: 118, genres: ["Comedy", "Crime"], overview: "Five bakers and a vault.", offers: [offer("Kinotheke", "rent", false), magpie] },
  { id: "movie-12", title: "The Last Projectionist", year: 1998, runtime: 96, genres: ["Drama"], overview: "He keeps the reels running although nobody comes.", offers: [offer("Jellyfin", "library", true)] },
  { id: "movie-13", title: "Nachtzug nach Irgendwo mit einem ziemlich langen Titel", year: 2025, runtime: 141, genres: ["Thriller"], overview: "", offers: [magpie], poster: null },
  { id: "movie-14", title: "Snow on Mars", year: 2020, runtime: 132, genres: ["Science Fiction", "Adventure"], overview: "The first winter on another planet.", offers: [offer("Flimmer", "stream", true), offer("Kinotheke", "buy", false)] },
];

const OLLAMA = "http://localhost:11434";
const PRESETS: Ai["presets"] = [
  { name: "ollama", label: "Ollama", url: OLLAMA, needs_key: false, key_url: null, local: true },
  { name: "lmstudio", label: "LM Studio", url: "http://localhost:1234/v1", needs_key: false, key_url: null, local: true },
  { name: "openai", label: "OpenAI", url: "https://openai.example/v1", needs_key: true, key_url: "https://openai.example/keys", local: false },
  { name: "openrouter", label: "OpenRouter", url: "https://openrouter.example/v1", needs_key: true, key_url: "https://openrouter.example/keys", local: false },
  { name: "mistral", label: "Mistral", url: "https://mistral.example/v1", needs_key: true, key_url: "https://mistral.example/keys", local: false },
  { name: "gemini", label: "Google Gemini", url: "https://gemini.example/v1", needs_key: true, key_url: "https://gemini.example/keys", local: false },
];
const chats = (name: string, size: string | null = null): AiModel => ({ name, size, chat: true, embed: false });
const embeds = (name: string, size: string | null = null): AiModel => ({ name, size, chat: false, embed: true });
const MODELS: Record<string, AiModel[]> = {
  [OLLAMA]: [embeds("embeddinggemma", "307M"), chats("gemma3:12b", "12.2B"), chats("qwen3:8b", "8.2B")],
  "http://localhost:1234/v1": [embeds("nomic-embed-text")],
  "https://openai.example/v1": [...Array.from({ length: 60 }, (_, i) => chats(`large-${i + 1}`)), embeds("text-embedding-small")],
};

const NOBODY = { provider: "", model: "" };

export function createFake(options: { setup?: boolean; signedIn?: boolean; settings?: Partial<Settings>; empty?: boolean; admin?: boolean; noModel?: boolean } = {}) {
  let nextId = 100;
  let signedIn = options.signedIn ?? !options.setup;
  let setup = !!options.setup;
  const me: Me = {
    id: 1, name: "Robin", picture: null, admin: options.admin ?? true,
    settings: {
      lang: "en", scale: "stars", detail: "poster", theme: { name: null, mode: "auto", color: null }, services: [8], public: false, ai: true, ai_at: "17:00", chat: true, chat_diary: true, chat_available: false, chat_seen: false, chat_count: 5, chat_note: "", jellyfin: null,
      watch: ["jellyfin", "streaming", "magpie"].map((source) => ({ source, on: true })),
      moods: [["😂", "Funny"], ["😭", "Sad"], ["🥰", "Heartwarming"], ["😱", "Thrilling"], ["🤯", "Mind-blowing"], ["🤔", "Thoughtful"], ["😌", "Calm"], ["🍿", "Fun"], ["😴", "Boring"], ["😡", "Annoying"]].map(([emoji, label]) => ({ emoji, label })),
      notify: { episode: true, season: true, rating: true },
      ...options.settings,
    },
  };
  const users = [{ id: 1, name: "Robin", picture: null as string | null, admin: true, public: false }, { id: 2, name: "Joba", picture: null, admin: false, public: true }];
  const seen = new Set(options.empty ? [] : ["tv-1/1/1", "tv-1/1/2", "tv-1/1/3", "tv-1/1/4", "tv-1/1/5", "tv-1/2/1", "tv-2/1/1"]);
  const listed = new Map<string, string>(options.empty ? [] : [["movie-10", day(1)], ["movie-13", day(5)], ["tv-3", day(9)]]);
  type FakeList = { id: number; name: string; creator: number; public: boolean; members: number[]; titles: Map<string, string> };
  let lists: FakeList[] = options.empty ? [] : [
    { id: 1, name: "Together", creator: 1, public: false, members: [1, 2], titles: new Map([["movie-14", day(2)], ["movie-10", day(3)]]) },
    { id: 2, name: "Worth crying over", creator: 2, public: true, members: [2], titles: new Map([["movie-12", day(8)]]) },
  ];
  let nextList = 3;
  const brief = (l: FakeList): List => ({
    id: l.id, name: l.name, public: l.public, mine: l.creator === 1, member: l.members.includes(1), count: l.titles.size,
    people: users.filter((u) => l.members.includes(u.id)).sort((a, b) => Number(b.id === l.creator) - Number(a.id === l.creator)).map(({ id, name }) => ({ id, name })),
    posters: [...l.titles.keys()].filter((x) => seedOf(x)?.poster !== null).slice(0, 3).map((x) => `/${x}.svg`),
  });
  const rows = (titles: Map<string, string>): Listed[] => [...titles].map(([x, added]) => ({ title: card(seedOf(x) as Seed), added })).sort((a, b) => b.added.localeCompare(a.added));
  type Row = Omit<Entry, "title"> & { title_id: string; user: number };
  const entry = (title_id: string, date: string | null, more: Partial<Row> = {}): Row => ({
    id: nextId++, title_id, user: 1, season: null, episode: null, episode_title: null, date, rating: null, moods: [], note: "", tags: [], fields: {}, source: "manual", ...more,
  });
  let entries: Row[] = options.empty ? [] : [
    entry("movie-12", null, { source: "letterboxd", rating: 7 }),
    ...Array.from({ length: 60 }, (_, i) => entry(i % 2 ? "movie-11" : "movie-14", day(400 - i * 4), { rating: (i % 10) + 1 })),
    entry("tv-1", day(9), { season: 1, rating: 8 }),
    entry("tv-1", day(9), { season: 1, episode: 4 }),
    entry("tv-1", day(9), { season: 1, episode: 5, rating: 9, moods: ["🤯"] }),
    entry("movie-12", day(6), { rating: 9, moods: ["🥰", "😌"], note: "The last reel broke my heart, in a good way.", tags: ["cinema"], fields: { who: "Joba", where: "Cinema" } }),
    entry("tv-1", day(3), { season: 2, episode: 1, rating: 8, moods: ["🤔"], note: "Slow start, great ending." }),
    entry("tv-2", day(2), { season: 1, episode: 1 }),
    entry("movie-11", day(1), { rating: 7, moods: ["😂", "🍿"] }),
    entry("movie-10", day(4), { user: 2, rating: 10, note: "Joba's note" }),
  ];
  let plugins: Plugin[] = [
    { ref: "service.tmdb", label: "TMDB", description: "Titles, posters and episodes. matinee doesn't work without it.", switchable: false, enabled: true, options: [{ key: "key", label: "API key", hint: "Free at themoviedb.org under Settings, API.", secret: true, value: "", set: true }, { key: "region", label: "Country", hint: "Two letters, like DE or US: decides which streaming services are shown.", secret: false, value: "DE", set: true }] },
    { ref: "source.jellyfin", label: "Jellyfin", description: "What is already in your own library.", switchable: true, enabled: true, options: [{ key: "url", label: "Address", hint: "", secret: false, value: "http://jellyfin.local:8096", set: true }] },
    { ref: "service.llm", label: "Language model", description: "Powers the chat.", switchable: true, enabled: true, options: [] },
    { ref: "field.who", label: "Watched with", description: "A field for the people you watched with.", switchable: true, enabled: true, options: [] },
  ];
  let tokens = [{ id: 1, name: "Laptop", created: day(20) }];
  let job: Import | null = null;
  let chosen = 0;
  const ai: Omit<Ai, "presets" | "search"> = {
    enabled: true,
    timeout: 120,
    providers: options.noModel ? [] : [{ id: "1", url: OLLAMA, has_key: false, removable: true }],
    jobs: { chat: options.noModel ? NOBODY : { provider: "1", model: "qwen3:8b" }, picks: NOBODY, embed: options.noModel ? NOBODY : { provider: "1", model: "embeddinggemma" } },
  };
  const llm = () => ai.enabled && !!ai.jobs.chat.model;
  const progress = () => {
    learned = ai.jobs.embed.model ? Math.min(900, learned + 300) : 0;
    return { known: learned, total: 900, building: !!ai.jobs.embed.model && learned < 900 };
  };
  let learned = 0;

  const seedOf = (id: string) => TITLES.find((x) => x.id === id);
  const whole = (id: string, season: number | null) => sorted(1).filter((e) => e.title_id === id && e.season === season && e.episode === null);
  const rated = (id: string, season: number | null) => whole(id, season).find((e) => e.rating)?.rating ?? null;
  const seasonsOf = (s: Seed): Season[] =>
    (s.seasons ?? []).map((x) => ({ n: x.n, name: x.name, episodes: x.titles.length, aired: x.aired, seen: x.titles.filter((_, i) => seen.has(`${s.id}/${x.n}/${i + 1}`)).length, rating: rated(s.id, x.n) }));
  const unseen = (s: Seed) => (s.seasons ?? []).filter((x) => x.n > 0).flatMap((x) => x.titles.slice(0, x.aired).map((title, i) => ({ season: x.n, episode: i + 1, title }))).filter((e) => !seen.has(`${s.id}/${e.season}/${e.episode}`));
  const card = (s: Seed): Card => ({
    id: s.id, kind: s.id.startsWith("tv") ? "tv" : "movie", title: s.title, year: s.year, runtime: s.runtime, genres: s.genres,
    poster: s.poster === null ? null : `/${s.id}.svg`, watch: s.offers.find((o) => o.mine || o.type === "search") ?? null,
    listed: listed.has(s.id), lists: lists.filter((l) => l.members.includes(1) && l.titles.has(s.id)).map((l) => l.id), seen: s.seasons ? !unseen(s).length : entries.some((e) => e.user === 1 && e.title_id === s.id),
  });
  const full = ({ title_id, user: _, ...e }: Row): Entry => ({
    ...e, title: card(seedOf(title_id) as Seed),
    episode_title: seedOf(title_id)?.seasons?.find((x) => x.n === e.season)?.titles[(e.episode ?? 0) - 1] ?? null,
  });
  const sorted = (user: number) => entries.filter((e) => e.user === user).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.id - a.id);
  const title = (s: Seed): Title => ({
    ...card(s), original: s.title, tagline: s.id === "tv-1" ? "Someone has to stay awake." : "", overview: s.overview, trailer: s.poster === null ? null : { youtube: "abc_DEF-123", name: `${s.title} | Official Trailer`, lang: "en" }, backdrop: s.poster === null ? null : `/${s.id}-wide.svg`,
    cast: [{ name: "Mira Falk", role: "Ada", photo: null }, { name: "Jonas Reet", role: "The Keeper", photo: null }, { name: "Ilse Brandt", role: "Harbour Master", photo: null }],
    rating: s.seasons ? rated(s.id, null) : null, seasons: seasonsOf(s), next: unseen(s)[0] ?? null, offers: s.offers, entries: sorted(1).filter((e) => e.title_id === s.id).map(full),
  });
  const pick = (x: string) => card(seedOf(x) as Seed);
  // made up as a whole: the sums are the Python server's work
  const recap = (year: number): Recap => ({
    year, so_far: year === new Date().getFullYear(), films: 84, shows: 6, episodes: 52, minutes: 11_940, months: [6, 9, 12, 5, 8, 3, 2, 7, 11, 34, 21, 18],
    top: [["movie-12", 10], ["tv-1", 9], ["movie-10", 9], ["movie-14", 8], ["movie-13", 8]].map(([x, rating]) => ({ title: pick(x as string), rating: rating as number })),
    genres: [["Drama", 31], ["Science Fiction", 22], ["Comedy", 14], ["Thriller", 9], ["Romance", 4]].map(([name, count]) => ({ name: name as string, count: count as number })),
    moods: [["🥰", 19], ["😂", 14], ["🤔", 8], ["😭", 5], ["🤯", 2]].map(([emoji, count]) => ({ emoji: emoji as string, count: count as number })),
    change: { genre: ["Comedy", "Drama"], mood: ["😂", "🥰"] },
    busiest: { date: `${year}-10-18`, count: 7, titles: ["tv-1", "movie-14", "movie-11"].map(pick) },
    streak: { days: 16, from: `${year}-10-09`, to: `${year}-10-24` },
    show: { title: pick("tv-1"), episodes: 31, minutes: 1488 }, longest: { title: pick("movie-13"), minutes: 191 },
    first: { title: pick("movie-14"), date: `${year}-01-02` }, last: { title: pick("movie-11"), date: `${year}-12-20` },
    people: ["Mira Falk", "Jonas Reet", "Ilse Brandt"].map((name, i) => ({ name, photo: null, titles: ["The Lighthouse Shift", "Snow on Mars", "A Quiet Harbour", "Marzipan Heist"].slice(i) })).filter((p) => p.titles.length > 1),
    quote: { text: "The last reel broke my heart, in a good way.", title: pick("movie-12"), date: `${year}-11-06` },
  });
  const touched = (e: Row) => e.rating !== null || e.moods.length || e.note || e.tags.length || Object.values(e.fields).some(Boolean);

  const ok = (body: unknown = {}): Answer => ({ status: 200, body });
  const fail = (status: number, error: string, more = {}): Answer => ({ status, body: { error, ...more } });

  function handle(method: string, url: string, body: Record<string, any> = {}): Answer {
    const { pathname, searchParams: q } = new URL(url, "http://fake");
    const path = pathname.replace(/^\/api\//, "");
    const [head, id, sub, n] = path.split("/");
    if (path === "status") return ok({ version: "0.1.0", setup, me: signedIn ? me : null });
    if (path === "setup" || path === "login") {
      if (path === "login" && body.password !== "testtest1") return fail(401, "Wrong name or password");
      setup = false;
      signedIn = true;
      return ok({ token: "x", me });
    }
    if (!signedIn) return fail(401, "Sign in first");
    if (path === "logout") signedIn = false;
    if (path === "me/settings") {
      Object.assign(me.settings, body);
      return ok(me);
    }
    if (path === "me/picture") {
      me.picture = users[0].picture = method === "DELETE" ? null : "/img/people/1.svg";
      return ok(me);
    }
    if (path === "me/password") return body.old === "testtest1" ? ok() : fail(400, "The old password is wrong");
    if (path === "search") return ok(TITLES.filter((s) => s.title.toLowerCase().includes((q.get("q") ?? "").toLowerCase())).map(card));
    if (path === "home/tonight") chosen++;
    if (path === "home" || path === "home/tonight")
      return ok({
        can_choose: true,
        next: TITLES.filter((s) => unseen(s).length && [...seen].some((k) => k.startsWith(`${s.id}/`))).map((s) => { const [e] = unseen(s); return { title: card(s), season: e.season, episode: e.episode, episode_title: e.title, left: unseen(s).length }; }),
        tonight: options.empty ? [] : chosen ? [{ title: card(seedOf("movie-13") as Seed), reason: { type: "text", text: "Something calm for once" } }] : [{ title: card(seedOf("movie-10") as Seed), reason: { type: "liked", title: "The Last Projectionist" } }, { title: card(seedOf("movie-14") as Seed), reason: { type: "list", name: "Together" } }, { title: card(seedOf("movie-13") as Seed), reason: { type: "listed" } }],
        recent: sorted(1).slice(0, 6).map(full),
      });
    if (head === "ai" && !me.admin) return fail(403, "Only an admin can do this");
    const provider = path.match(/^ai\/providers(?:\/(\w+))?/);
    if (provider && path.endsWith("/models")) return ok(MODELS[ai.providers.find((p) => p.id === provider[1])?.url ?? ""] ?? []);
    if (provider && method === "DELETE") {
      ai.providers = ai.providers.filter((p) => p.id !== provider[1]);
      for (const job of ["chat", "picks", "embed"] as const) if (ai.jobs[job].provider === provider[1]) ai.jobs[job] = NOBODY;
    } else if (provider) {
      const old = ai.providers.find((p) => p.id === body.id);
      const has_key = body.key === undefined ? !!old?.has_key && old.url === body.url : !!body.key;
      if (!MODELS[body.url]) return fail(502, `${new URL(body.url).host} can't be reached`);
      if (body.url.startsWith("https:") && !has_key) return fail(502, `${new URL(body.url).host} refused the key or login`);
      const next = { id: old?.id ?? String(nextId++), url: body.url, has_key, removable: true };
      ai.providers = old ? ai.providers.map((p) => (p === old ? next : p)) : [...ai.providers, next];
    }
    if (path === "ai/test") return ok({ text: [...new Set(Object.values(ai.jobs).map((j) => j.model).filter(Boolean))].join(", ") + " answered" });
    if (head === "ai") {
      if (path === "ai" && method === "POST") {
        ai.enabled = body.enabled ?? ai.enabled;
        ai.timeout = body.timeout ?? ai.timeout;
        ai.jobs = { ...ai.jobs, ...body.jobs };
      }
      return ok({ ...ai, presets: PRESETS, search: progress() });
    }
    if (path === "chat") {
      const titles = [["movie-11", "Five bakers and a vault: light, quick and never mean."], ["movie-13", "A night train, if you want more tension."]];
      return {
        status: 200,
        lines: [
          { type: "step", id: 1, tool: "find_by_description", text: "Looking for “something light”", state: "running", detail: "", found: null, titles: [], seconds: 0 },
          { type: "step", id: 1, tool: "find_by_description", text: "Looking for “something light”", state: "done", detail: "Mood: light-hearted · Ideas: Marzipan Heist", found: 24, titles: TITLES.slice(3).map(({ id, title, year, poster }) => ({ id, title, year, poster: poster === null ? null : `/${id}.svg` })), seconds: 2.4 },
          { type: "step", id: 2, tool: "read_diary", text: "Reading your diary", state: "failed", detail: "", found: null, titles: [], seconds: 0.2 },
          { type: "step", id: 3, tool: "write", text: "Choosing the best ones", state: "running", detail: "", found: null, titles: [], seconds: 0 },
          { type: "step", id: 3, tool: "write", text: "Choosing the best ones", state: "done", detail: "", found: null, titles: [], seconds: 6 },
          { type: "answer", text: `Two that fit, answer ${body.messages.length}.`, titles: titles.map(([id, reason]) => ({ title: card(seedOf(id) as Seed), reason })), model: "qwen3:8b", seconds: 8.7 },
        ],
      };
    }
    if (path === "watchlist" || (head === "lists" && sub === "titles")) {
      const titles = head === "lists" ? lists.find((l) => l.id === Number(id))?.titles : listed;
      if (!titles) return fail(404, "This list is gone");
      if (method !== "POST") return ok(rows(titles));
      if (body.on) titles.set(body.title, day(0));
      else titles.delete(body.title);
      return ok();
    }
    if (head === "lists") {
      let list = lists.find((l) => l.id === Number(id));
      if (id && !list) return fail(404, "This list is gone");
      if (method === "DELETE") {
        lists = lists.filter((l) => l !== list);
        return ok();
      }
      if (method === "POST") {
        if (!list) lists.push((list = { id: nextList++, name: "", creator: 1, public: false, members: [1], titles: new Map() }));
        Object.assign(list, { name: body.name, public: body.public, members: [...new Set([1, ...body.members])] });
        return ok(brief(list));
      }
      return ok(list ? { ...brief(list), titles: rows(list.titles) } : lists.map(brief));
    }
    if (head === "titles") {
      const s = seedOf(id);
      if (!s) return fail(404, "Unknown title");
      if (sub === "rating") {
        let row = whole(id, body.season ?? null)[0];
        if (!row) entries.push((row = entry(id, day(0), { season: body.season ?? null })));
        row.rating = body.rating;
        return ok({ entry: full(row) });
      }
      if (sub === "season") {
        const season = s.seasons?.find((x) => x.n === Number(n));
        return ok(season?.titles.map((name, i): Episode => ({ n: i + 1, title: name, overview: "What happens in this episode, in one or two sentences.", air: i < season.aired ? day(200 - i * 7) : day(-7 * (i - season.aired + 1)), runtime: s.runtime, still: null, aired: i < season.aired, seen: seen.has(`${id}/${n}/${i + 1}`) })) ?? []);
      }
      return ok(title(s));
    }
    if (path === "diary") {
      const rows = sorted(Number(q.get("user") ?? 1));
      const month = q.get("month");
      if (month) return ok({ entries: rows.filter((e) => e.date?.startsWith(month)).map(full), next: null });
      const from = Number(q.get("before") ?? 0);
      return ok({ entries: rows.slice(from, from + 50).map(full), next: rows.length > from + 50 ? String(from + 50) : null });
    }
    if (head === "diary") {
      const dated = sorted(Number(q.get("user") ?? 1)).flatMap((e) => e.date ?? []);
      const days: Record<string, number> = {};
      for (const d of dated) if (d.startsWith(id)) days[d] = (days[d] ?? 0) + 1;
      return ok({ year: Number(id), days, years: [...new Set(dated.map((d) => Number(d.slice(0, 4))))] });
    }
    if (path === "recap/music") return ok({ tracks: 1 });
    if (path === "recap/music/0") return ok();
    if (head === "recap") return entries.some((e) => e.user === 1 && e.date?.startsWith(id)) ? ok(recap(Number(id))) : fail(404, "Your diary has nothing for this year");
    if (path === "log") {
      const s = seedOf(body.title) as Seed;
      const earlier = unseen(s).filter((e) => body.episode === undefined ? body.season === undefined || e.season === body.season : e.season < body.season || (e.season === body.season && e.episode < body.episode));
      if (body.previous) for (const e of earlier) seen.add(`${s.id}/${e.season}/${e.episode}`);
      if (body.episode !== undefined) seen.add(`${s.id}/${body.season}/${body.episode}`);
      const { title: _title, previous: _previous, ...given } = body;
      const row = entry(s.id, body.date === undefined ? day(0) : body.date, { season: null, episode: null, ...given });
      entries.push(row);
      listed.delete(s.id);
      return ok({ entry: full(row), missed: body.previous ? 0 : earlier.length });
    }
    if (head === "entries") {
      const row = entries.find((e) => e.id === Number(id));
      if (!row) return fail(404, "This entry is gone");
      if (method === "DELETE") {
        entries = entries.filter((e) => e !== row);
        if (!entries.some((e) => e.title_id === row.title_id && e.season === row.season && e.episode === row.episode)) seen.delete(`${row.title_id}/${row.season}/${row.episode}`);
        return ok();
      }
      return ok(full(Object.assign(row, body)));
    }
    if (path === "seen") {
      const season = seedOf(body.title)?.seasons?.find((x) => x.n === body.season);
      const numbers = body.episode === undefined ? Array.from({ length: season?.aired ?? 0 }, (_, i) => i + 1) : [body.episode];
      const hit = (e: Row) => e.user === 1 && e.title_id === body.title && e.season === body.season && numbers.includes(e.episode);
      const loses = body.seen ? 0 : entries.filter((e) => hit(e) && touched(e)).length;
      if (loses && !body.force) return fail(409, "Ratings, moods or notes would be lost", { loses });
      for (const x of numbers) seen[body.seen ? "add" : "delete"](`${body.title}/${body.season}/${x}`);
      if (!body.seen) entries = entries.filter((e) => !hit(e));
      return ok();
    }
    if (path === "meta")
      return ok({
        fields: [{ key: "who", label: "Watched with", suggest: ["Joba"] }, { key: "where", label: "Watched at", suggest: ["Cinema"] }],
        sources: [{ source: "jellyfin", label: "Jellyfin", description: "What is already in your own library.", ready: true }, { source: "streaming", label: "Streaming services", description: "The services you ticked, then free ones, then renting and buying.", ready: true }, { source: "magpie", label: "magpie", description: "Search for the title in magpie when it runs nowhere else.", ready: false }],
        providers: ["Flimmer", "Kinotheke", "Nordlicht+", "Videopalast", ...Array.from({ length: 60 }, (_, i) => `Channel ${i + 1}`)].map((name, i) => ({ id: i + 8, name, logo: `/logo-${name.toLowerCase().replace(/\W/g, "")}.svg` })),
        region: "DE", themes, notifier: true, llm: llm(),
      });
    if (path === "plugins/test") return ok({ text: "TMDB answered: the key works" });
    if (path === "plugins") {
      if (method === "POST")
        plugins = plugins.map((p) => (p.ref === body.ref ? { ...p, enabled: body.enabled ?? p.enabled, options: p.options.map((o) => ({ ...o, value: o.secret ? "" : (body.options?.[o.key] ?? o.value) })) } : p));
      return ok(plugins);
    }
    if (path === "jellyfin/accounts") return ok([{ id: "a1", name: "robin" }, { id: "b2", name: "living room" }]);
    if (head === "tokens") {
      if (method === "GET") return ok(tokens);
      if (method === "DELETE") {
        tokens = tokens.filter((x) => x.id !== Number(id));
        return ok(tokens);
      }
      tokens = [...tokens, { id: nextId++, name: body.name, created: day(0) }];
      return ok({ token: "mt_example", url: "http://matinee.local/mcp" });
    }
    if (head === "users") {
      if (method === "POST") users.push({ id: nextId++, name: body.name, picture: null, admin: false, public: false });
      if (method === "DELETE") users.splice(users.findIndex((u) => u.id === Number(id)), 1);
      return ok(users);
    }
    if (path === "import/letterboxd") job = { running: true, done: 0, total: 3, added: 0, skipped: 0, listed: 0, missing: [], error: null };
    if (head === "import") {
      if (job?.running && method === "GET") job = ++job.done < 3 ? { ...job } : { ...job, running: false, added: 2, listed: 1, missing: ["Unknown Reel (1931)"] };
      return ok(job);
    }
    return ok();
  }
  return handle;
}

/** A drawing in place of a poster, a wide picture or a logo; its colours come from the name. */
export function fakeImage(path: string) {
  const name = path.split("/").pop()?.replace(".svg", "") ?? "";
  const hue = ([...name.replace("-wide", "")].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7) * 137) % 360;
  const [w, h] = name.startsWith("logo") ? [60, 60] : name.endsWith("-wide") ? [1280, 720] : [300, 450];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="hsl(${hue} 65% 58%)"/><stop offset="1" stop-color="hsl(${(hue + 70) % 360} 60% 24%)"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.66}" cy="${h * 0.34}" r="${h * 0.17}" fill="hsl(${(hue + 160) % 360} 80% 78%)"/>
    <path d="M0 ${h * 0.78} Q${w * 0.3} ${h * 0.6} ${w * 0.55} ${h * 0.76} T${w} ${h * 0.7} V${h} H0z" fill="hsl(${(hue + 40) % 360} 50% 14%)"/></svg>`;
}
