# API

JSON over HTTP, all under `/api`. The browser signs in with a cookie, other clients send
`Authorization: Bearer <token>`. Errors are `{"error": "English sentence"}` with 400 (bad input), 401 (sign in),
403 (not allowed), 404 or 502 (a service behind matinee failed). Clients translate known sentences and show the rest.

Bodies are JSON. Dates are `YYYY-MM-DD`. Ratings are integers 1 to 10 or `null`; the client shows them as half stars
(`rating / 2` of 5) or as a number, depending on `settings.scale`. Text such as titles comes in the user's language.

A title id is `movie-603` or `tv-95396` (kind and TMDB id).

## Types

```ts
type Kind = "movie" | "tv";

type Card = {                 // a title in a list
  id: string; kind: Kind; title: string; year: number | null;
  poster: string | null;      // path, see Images
  runtime: number | null;     // minutes
  genres: string[];
  watch: Offer | null;        // the best way for this user to watch it, null when there is none
  listed: boolean;            // on my watchlist
  lists: number[];            // the lists it is on, of those I'm a member of
  seen: boolean;              // movie: has an entry; tv: every aired episode seen
};

type Offer = {
  source: string;             // plugin name: "jellyfin" | "streaming" | "magpie" | ...
  label: string;              // "Netflix", "Jellyfin", "Search in magpie" (translate this one)
  url: string | null;         // opens the title itself if known
  logo: string | null;        // path, see Images
  mine: boolean;              // true: can be watched right now; false: magpie search, rent, buy, unsubscribed service
  type: "library" | "stream" | "free" | "rent" | "buy" | "search";
};

type Season = { n: number; name: string; episodes: number; aired: number; seen: number; rating: number | null };
type Episode = { n: number; title: string; overview: string; air: string | null; runtime: number | null;
                 still: string | null; aired: boolean; seen: boolean };

type Title = Card & {
  original: string; tagline: string; overview: string; backdrop: string | null;
  trailer: { youtube: string; name: string; lang: string } | null;   // a video id for youtube-nocookie.com
  cast: { name: string; role: string; photo: string | null }[];
  rating: number | null;      // of my newest rated entry for the whole show; null for films. Season.rating likewise
  seasons: Season[];          // [] for films
  next: { season: number; episode: number; title: string } | null; // next unseen aired episode
  offers: Offer[];            // every way to watch, best first
  entries: Entry[];           // mine, newest first
};

type Entry = {
  id: number; title: Card; season: number | null; episode: number | null; episode_title: string | null;
  date: string | null;        // null: seen, but no idea when (imports)
  rating: number | null; moods: string[] /* the emojis */; note: string; tags: string[];
  fields: Record<string, string>; // plugin fields by key, e.g. {"who": "Ben", "where": "Cinema"}
  source: string;             // "manual" | "letterboxd" | "jellyfin" | "claude"
};

type Settings = {             // per person
  lang: "en" | "de"; scale: "stars" | "ten";
  detail: "poster" | "stage" | "compact";     // layout of the detail page
  theme: {
    name: string | null;                      // a palette from meta.themes; wins over color
    mode: "auto" | "light" | "dark";          // auto follows the device
    color: string | null;                     // "#rrggbb" tints background and accent, null is neutral
  };
  services: number[];         // provider ids the person subscribes to
  watch: { source: string; on: boolean }[];   // where to look first, in order; the first hit becomes Card.watch
  moods: { emoji: string; label: string }[];  // the person's own set, 1 to 24
  public: boolean;            // others in the household may read my diary
  jellyfin: string | null;    // the person's Jellyfin account; what they finish there is logged from then on
  ai: boolean;                // let the household's LLM pick for "For you"; off: rules only
  ai_at: string;              // "17:00", when it picks anew every day, in the server's time zone
  chat: boolean;              // show the chat button
  chat_diary: boolean;        // the chat may read this person's diary and knows their taste, default true
  chat_available: boolean;    // suggest only what they can watch right now, default false
  chat_seen: boolean;         // may suggest what they have already seen, default false
  chat_count: 3 | 5 | 8;      // how many titles an answer shows at most, default 5
  chat_note: string;          // what it should always keep in mind, up to 500 characters: "no horror, we watch with kids"
  notify: { episode: boolean; season: boolean; rating: boolean }; // new episode today, new season announced,
                              // something Jellyfin logged still has no rating
};

type User = { id: number; name: string; admin: boolean; picture: string | null }; // picture: a whole address, "/img/people/….jpg"
type Me = User & { settings: Settings };
```

## Signing in

| Route | Does |
|---|---|
| `GET /api/status` | public: `{version, setup: boolean, me: Me \| null}`. `setup: true` means there is no account yet |
| `POST /api/setup` `{name, password}` | public, only while `setup` is true: creates the first account (admin) and signs in: cookie and `{token, me}` as with login |
| `POST /api/login` `{name, password}` | public: sets the cookie and returns `{token, me}`; apps keep the token |
| `POST /api/logout` | ends this session |
| `POST /api/me/password` `{old, new}` | at least 8 characters; ends all other sessions |
| `POST /api/me/picture` | a JPEG as the raw body (`Content-Type: image/jpeg`, up to 1 MB), returns `Me`. Clients cut it to a square of 512 pixels first |
| `DELETE /api/me/picture` | takes it away, returns `Me` |
| `POST /api/me/settings` `Partial<Settings>` | saves, returns `Me` |

## Titles

| Route | Returns |
|---|---|
| `GET /api/search?q=` | `Card[]`, TMDB search over films and shows |
| `GET /api/titles/<id>` | `Title` |
| `GET /api/titles/<id>/season/<n>` | `Episode[]` |
| `POST /api/titles/<id>/rating` `{rating, season?}` | rates a show or one season as a whole: in its newest entry, or in a new one from today. `null` clears the rating that is shown. Returns `{entry: Entry}`, to add a mood or note right away |

## Diary and progress

| Route | Does |
|---|---|
| `GET /api/diary?before=<cursor>&limit=50&user=<id>&month=YYYY-MM` | `{entries: Entry[], next: string \| null}`, newest first, undated last. `next` is the cursor for the following page, `limit` at most 200. `month` returns the whole month, no paging. `user`: someone whose diary is public |
| `GET /api/diary/YYYY?user=<id>` | `{year, days: {"YYYY-MM-DD": number}, years: number[]}`: how many entries each day of the year has, and every year with a dated entry, newest first |
| `GET /api/recap/YYYY` | my own year added up, see below. 404 when nothing is dated in it |
| `GET /api/recap/music` | `{tracks: number}`: how many tracks there are, the `.m4a` and `.mp3` files in `recap/` in the data folder, else one that comes with matinee. The apps shuffle them |
| `GET /api/recap/music/<n>` | one of them as sound, counted from 0 |
| `POST /api/log` `{title, season?, episode?, date?, previous?, rating?, moods?, note?, tags?, fields?}` | adds an entry, `date` defaults to today, `null` means no idea when. With an episode it also marks it seen. A show without `episode` is an entry for that season, without `season` too for the whole show; both can be rated like any entry. `previous: true` marks every earlier aired episode seen too, or every aired one of that season or show, without diary entries. Returns `{entry: Entry, missed: number}`: `missed` counts those episodes that are still unseen (0 after `previous`). Specials never count and are never marked along. Takes the title off my watchlist, but not off any list |
| `POST /api/entries/<id>` `Partial<{date, rating, moods, note, tags, fields}>` | edits, returns `Entry` |
| `DELETE /api/entries/<id>` | deletes the entry; an episode without another entry becomes unseen |
| `POST /api/seen` `{title, season, episode?, seen}` | marks an episode, or a whole season without `episode`, seen (no diary entry) or unseen. Unseen deletes the entries of those episodes. If that would lose a rating, mood, note, tag or field it answers 409 `{"error", "loses": number}` unless `force: true` |

Ask before logging: when the user logs an episode and earlier aired ones are unseen, the client asks
"Mark the earlier episodes as seen too?" with "All up to here", "Only this one" and "Cancel". It knows from the
loaded season and `Title.seasons` whether to ask. Never show a separate "up to here" button.

An episode is logged with that one tap. A film, a season or a whole show opens a form first and is posted as a whole when it
is saved: a film with today's date, a season or show without one and with "Mark all episodes as seen" (`previous`) on if some are unseen.

A recap, for the full-screen story both apps make of it. The apps write the sentences, the numbers come from here:

```ts
type Recap = {
  year: number; so_far: boolean;        // so_far: the year isn't over
  films: number; shows: number;         // different ones
  episodes: number; minutes: number;    // every viewing. Minutes come from running times, unknown ones count as 0
  months: number[];                     // films and episodes in each of the twelve months
  top: { title: Card; rating: number }[];       // at most 5, rated as a whole
  genres: { name: string; count: number }[];    // at most 5, count is titles
  moods: { emoji: string; count: number }[];    // at most 5, count is entries
  change: { genre: [string, string] | null; mood: [string, string] | null }; // favourite in the first and second half of the entries, null when it stayed
  busiest: { date: string; count: number; titles: Card[] } | null;           // at most 3 titles
  streak: { days: number; from: string; to: string } | null;                 // days in a row
  show: { title: Card; episodes: number; minutes: number } | null;           // the one with the most episodes
  longest: { title: Card; minutes: number } | null;                          // film
  first: { title: Card; date: string }; last: { title: Card; date: string };
  people: { name: string; photo: string | null; titles: string[] }[];        // at most 5, in two titles or more
  quote: { text: string; title: Card; date: string } | null;                 // from my notes, never part of a summary
};
```

An entry for a whole season or show may be only a rating, so it counts as a title but not as episodes, minutes, a
busy day or a streak. Episodes that were ticked off without an entry have no date and don't count at all.

## Home and lists

| Route | Returns |
|---|---|
| `GET /api/home` | `{next: {title: Card, season, episode, episode_title, left: number}[], tonight: {title: Card, reason: Reason}[], can_choose: boolean, recent: Entry[]}`; `left`: aired unseen episodes |
| `POST /api/home/tonight` | has the LLM pick anew right now, if possible other titles, and returns the same as `GET /api/home`. Takes up to a minute or two. Offer it next to "For you" when `can_choose` |
| `GET /api/watchlist` | `{title: Card, added: string}[]`, newest first. Only mine, nobody else sees it |
| `POST /api/watchlist` `{title, on}` | adds or removes |
| `GET /api/lists` | `List[]`: those I'm a member of by name, then those others show to everyone |
| `POST /api/lists` `{name, members?: number[], public?}` | makes a list, returns `List` |
| `GET /api/lists/<id>` | `List & {titles: {title: Card, added: string}[]}`, newest first. 404 when I may not see it |
| `POST /api/lists/<id>` `Partial<{name, members, public}>` | creator only: changes it, returns `List`. `members` replaces them; the creator always stays one |
| `DELETE /api/lists/<id>` | creator only: deletes the list for everyone |
| `POST /api/lists/<id>/titles` `{title, on}` | members only: adds or removes a title |

```ts
type List = {
  id: number; name: string;
  public: boolean;            // everyone in the household may look at it
  mine: boolean;              // I made it
  member: boolean;            // I can put titles on it; else it is only shown to me
  people: { id: number; name: string }[]; // the members, who made it first
  count: number;
  posters: string[];          // of its newest titles, at most 3
};
```

When the creator is deleted, the list goes to the member who has been in the household longest; without one it is deleted.

`Reason` is `{"type": "liked", "title": "Arrival"}` (because you liked that), `{"type": "list", "name": "Together"}`
(on a list of yours), `{"type": "listed"}` (on your watchlist), or `{"type": "text", "text": "..."}`: a sentence by the LLM in the
user's language, show it as it is. `tonight` starts with picks by rule; with `settings.ai` the LLM's picks replace them
as soon as they are there. It picks anew every day at `settings.ai_at`; until then the last picks stay.

## Chat

`POST /api/chat` `{messages: {role: "user" | "assistant", text: string, titles?: string[]}[]}` asks the household's LLM,
which searches by itself. The client keeps the conversation and sends it whole (the server reads the last 12 messages);
`titles` are the ids an earlier answer showed. The answer is a stream of JSON lines (`application/x-ndjson`):

- `{"type": "step", "id": number, "tool": string, "text": string, "state": "running" | "done" | "failed", "detail": string,
  "found": number | null, "titles": {id, title, year, poster}[], "seconds": number}`: one thing it does, in the person's
  language. The same `id` comes again when it is finished: replace the step. `text` is like "Sucht nach „traurige Dramen“",
  `detail` how it searched ("Stimmung: tearjerker · Ideen: Hachiko"), often empty; `titles` up to 8 of what it found
- `{"type": "answer", "text": string, "titles": {"title": Card, "reason": string}[], "model": string, "seconds": number}`:
  always the last line on success. `text` is plain text, `titles` may be empty
- `{"type": "error", "error": string}`: the last line when something failed

It takes 5 to 90 seconds. Closing the connection cancels it. Titles are cards with the usual actions (open, log, save);
the chat itself never changes anything. Show the button only when `meta.llm` and `settings.chat` are true.
Show the steps while it works, and keep them folded away under the answer ("How I searched").

## Language models

For admins. The clients show this under "AI"; hide `service.llm` in the plugin list.

A provider is an address with a key, connected once. Three jobs each use a model of one of them: `chat` answers in the
chat, `picks` chooses the suggestions, `embed` searches by meaning.

- `GET /api/ai` → `{enabled, timeout: number, presets: {name, label, url, needs_key, key_url: string | null, local: boolean}[], providers: {id: string, url, has_key: boolean, removable: boolean}[], jobs: {chat: Job, picks: Job, embed: Job}, search: {known, total, building}}`
  with `Job = {provider: string, model: string}`. Both are empty when nobody does it; for `picks` that means the chat's model.
  `timeout` is how many seconds an answer may take. A provider that isn't `removable` comes from the server's environment
- `POST /api/ai/providers` `{id?, url, key?}` → like `GET`, and `id`. Adds a provider, or changes the one with that `id`. It is only saved when it
  answers. Leave `key` out to keep the saved one, which is only possible for the same address; `key: ""` clears it
- `DELETE /api/ai/providers/{id}` → like `GET`. Its jobs are nobody's afterwards
- `GET /api/ai/providers/{id}/models` → `{name, size: string | null, chat: boolean, embed: boolean}[]`: what it offers right now. `chat` models also do `picks`
- `POST /api/ai` `{enabled?, timeout?, jobs?: {chat?: Job, picks?: Job, embed?: Job}}` → like `GET`. An empty job switches it off. `timeout` is 10 to 600
- `POST /api/ai/test` → `{text}`: asks the saved models something small, takes up to `timeout`

A preset with `local: false` sends things to that company: say so before saving a job. For `chat` questions, ratings and, with
`chat_diary`, the diary; for `picks` titles, ratings and moods; for `embed` questions and descriptions of titles.

## Settings

| Route | Does |
|---|---|
| `GET /api/meta` | `{fields: {key, label, suggest: string[]}[], sources: {source, label, description, ready: boolean}[], providers: {id, name, logo}[], region: string}`. `fields` are the custom entry fields to draw, `suggest` earlier values. `ready: false`: an admin has to configure it first |
| `GET /api/plugins` | admin: `{ref, label, description, switchable, enabled, options: {key, label, hint, secret, value, set: boolean}[]}[]`; secrets come back as `""` with `set: true` |
| `POST /api/plugins` `{ref, enabled?, options?}` | admin: saves one plugin, returns the list; an empty secret keeps the stored one |
| `POST /api/plugins/test` `{ref, options?}` | admin: `{text}` or an error |
| `GET /api/jellyfin/accounts` | `{id, name}[]` to pick from, without those someone else picked; `[]` while Jellyfin isn't set up |
| `GET /api/tokens` | `{id: number, name: string, created: string}[]`: my access tokens for Claude (MCP) |
| `POST /api/tokens` `{name}` | `{token, url}`: shown once. `url` is the MCP address. Offer the command `claude mcp add --transport http matinee <url> --header "Authorization: Bearer <token>"` to copy |
| `DELETE /api/tokens/<id>` | revokes it, returns the list |
| `GET /api/users` | `(User & {public: boolean})[]`, everyone in the household |
| `POST /api/users` `{name, password}` | admin: adds a person |
| `DELETE /api/users/<id>` | admin: deletes a person and their diary; not yourself |

`GET /api/meta` has `themes: {name, label, light: Palette, dark: Palette}[]`, complete palettes with the colours `bg`,
`card`, `fg`, `muted`, `line`, `control`, `accent`, `on_accent` as "#rrggbb". Clients keep the chosen palette locally, so
that the app starts in the right colours.

`GET /api/meta` also has `llm: boolean`: whether an admin set up a language model; without one hide everything about it
except the disabled `settings.ai` and `settings.chat` switches with an explanation. And `notifier: boolean`: whether an admin set up a way to send notifications. Without one, show
the notification switches disabled with a short explanation.

An access token only works at `/mcp`, where Claude can read, log, rate and save titles, but never delete.

## Import

| Route | Does |
|---|---|
| `POST /api/import/letterboxd` | the export zip as the raw body (`Content-Type: application/zip`, up to 20 MB); starts and returns `Import` |
| `GET /api/import` | `Import \| null`, poll it once a second |

`Import` is `{running: boolean, done: number, total: number, added: number, skipped: number, listed: number,
missing: string[], error: string | null}`. Importing the same file twice adds nothing.

## Images

`GET /img/<size><path>` with size `w185`, `w500`, `w1280` and the path from the JSON, which starts with `/`. Public,
cached on the server's disk. Example: `/img/w500/abc.jpg`. Pictures of people come with their whole address.
