// What a year has to tell, one screen each. draw.ts turns a screen into a picture.
import { formatDate, runtimeText } from "../lib/format";
import { known, lang, t } from "../lib/i18n";
import type { Card, Mood, Recap, Settings } from "../lib/types";

export type Picture = { path: string | null; title: string; caption?: string };
export type Row = { label: string; value: string; share: number };
export type Block =
  /** count: this number in the text runs up from zero */
  | { type: "kicker" | "big" | "text" | "small"; text: string; count?: number }
  | { type: "posters" | "faces"; items: Picture[] }
  | { type: "months"; values: number[]; names: string[] }
  | { type: "rows"; items: Row[] }
  | { type: "stats"; items: { value: string; label: string }[] };
export type Color = "mustard" | "petrol" | "red" | "coral" | "cream";
export type Slide = { id: string; color: Color; blocks: Block[] };

const films = (n: number) => (n === 1 ? t("1 film") : t("{n} films", { n }));
const shows = (n: number) => (n === 1 ? t("1 show") : t("{n} shows", { n }));
const episodes = (n: number) => (n === 1 ? t("1 episode") : t("{n} episodes", { n }));
const titles = (n: number) => (n === 1 ? t("1 title") : t("{n} titles", { n }));
const hours = (minutes: number) => Math.round(minutes / 60);
const day = (iso: string) => formatDate(iso, { day: "numeric", month: "long" });
const poster = (card: Card, caption?: string): Picture => ({ path: card.poster, title: card.title, caption });

export function slidesOf(r: Recap, scale: Settings["scale"], moods: Mood[]): Slide[] {
  const slides: Slide[] = [];
  const add = (id: string, color: Color, ...blocks: (Block | false | null | undefined | "" | 0)[]) => slides.push({ id, color, blocks: blocks.filter((b): b is Block => !!b) });
  const kicker = (text: string): Block => ({ type: "kicker", text });
  const big = (text: string, count?: number): Block => ({ type: "big", text, count });
  const text = (line: string): Block => ({ type: "text", text: line });
  const small = (line: string): Block => ({ type: "small", text: line });
  const stars = (n: number) => (scale === "ten" ? `${n}/10` : `★ ${(n / 2).toLocaleString(lang())}`);
  const rows = (items: { label: string; count: number }[]): Block => ({ type: "rows", items: items.map((i) => ({ label: i.label, value: String(i.count), share: i.count / items[0].count })) });
  const mood = (emoji: string) => [emoji, known(moods.find((m) => m.emoji === emoji)?.label ?? "")].filter(Boolean).join(" ");
  const counts = [r.films && films(r.films), r.shows && shows(r.shows), r.episodes && episodes(r.episodes)].flatMap((x) => (x ? [x.replace(" ", "\u00a0")] : [])).join(" · ");
  const h = hours(r.minutes);
  const covers = [...new Map([...r.top.map((x) => x.title), r.first.title, r.last.title, r.show?.title, r.longest?.title].flatMap((c) => (c?.poster ? [[c.id, c]] : []))).values()];

  add("start", "mustard", kicker("matinee"), big(t("Your {year}", { year: r.year })), text(r.so_far ? t("Here's what you've watched so far.") : t("Here's what you watched.")), covers.length > 2 && { type: "posters", items: covers.slice(0, 3).map((c) => ({ path: c.poster, title: "" })) });

  add(
    "total", "petrol", kicker(t("All together")), h > 1 ? big(t("{n} hours", { n: h }), h) : big(titles(r.films + r.shows), r.films + r.shows), (h > 1 || r.episodes) && text(counts),
    h >= 48 && small(t("That's {n} whole days on the sofa. Without getting up.", { n: Math.floor(h / 24) })),
  );

  const most = Math.max(...r.months);
  if (r.months.filter(Boolean).length > 1) {
    const names = r.months.map((_, i) => formatDate(`${r.year}-${String(i + 1).padStart(2, "0")}-01`, { month: "long" }));
    add(
      "months", "coral", kicker(t("Your busiest month")), big(names[r.months.indexOf(most)]), text(t("{n} films and episodes", { n: most })), { type: "months", values: r.months, names },
      most >= 20 && small(t("There was no getting you off the sofa.")),
    );
  }

  if (r.top.length)
    add("top", "red", kicker(r.top.length > 1 ? t("Your favourites") : t("Your favourite")), text(r.top[0].title.title), { type: "posters", items: r.top.map((x) => poster(x.title, stars(x.rating))) });

  if (r.genres.length)
    add(
      "genres", "cream", kicker(t("Your genre")), big(r.genres[0].name), rows(r.genres.map((g) => ({ label: g.name, count: g.count }))),
      r.change.genre && small(t("It began with {a} and turned into {b}.", { a: r.change.genre[0], b: r.change.genre[1] })),
    );

  if (r.moods.length)
    add(
      "moods", "mustard", kicker(t("Your mood")), big(mood(r.moods[0].emoji)), rows(r.moods.map((m) => ({ label: mood(m.emoji), count: m.count }))),
      r.change.mood && small(t("At first it was mostly {a}, later {b}.", { a: mood(r.change.mood[0]), b: mood(r.change.mood[1]) })),
    );

  if (r.busiest)
    add(
      "day", "petrol", kicker(t("Your busiest day")), big(day(r.busiest.date)), text(t("{n} films and episodes in one day", { n: r.busiest.count })), { type: "posters", items: r.busiest.titles.map((c) => poster(c)) },
      r.busiest.count >= 5 && small(t("We hope someone brought you food.")),
    );

  if (r.streak)
    add("streak", "coral", kicker(t("Longest streak")), big(t("{n} days", { n: r.streak.days }), r.streak.days), text(t("in a row, from {a} to {b}", { a: day(r.streak.from), b: day(r.streak.to) })), r.streak.days >= 14 && small(t("Even the popcorn needed a break.")));

  if (r.show)
    add("show", "red", kicker(t("Your most-watched show")), { type: "posters", items: [poster(r.show.title)] }, text(r.show.title.title), small([episodes(r.show.episodes), hours(r.show.minutes) > 1 && t("{n} hours", { n: hours(r.show.minutes) })].filter(Boolean).join(" · ")));

  if (r.longest && r.films > 1)
    add(
      "longest", "mustard", kicker(t("Your longest film")), { type: "posters", items: [poster(r.longest.title)] }, text(r.longest.title.title), small(runtimeText(r.longest.minutes)),
      r.longest.minutes >= 180 && small(t("Hopefully with a break in the middle.")),
    );

  if (r.people.length)
    add("people", "cream", kicker(t("Familiar faces")), text(t("You saw {name} in {n} titles.", { name: r.people[0].name, n: r.people[0].titles.length })), { type: "faces", items: r.people.map((p) => ({ path: p.photo, title: p.name, caption: titles(p.titles.length) })) });

  if (r.first.date !== r.last.date)
    add("ends", "petrol", kicker(r.so_far ? t("The first and the latest") : t("The first and the last")), { type: "posters", items: [poster(r.first.title, day(r.first.date)), poster(r.last.title, day(r.last.date))] });

  if (r.quote) add("quote", "red", kicker(t("In your own words")), text(t("“{text}”", { text: r.quote.text })), small(`${r.quote.title.title}, ${day(r.quote.date)}`));

  const facts = [
    h > 1 && { value: String(h), label: t("hours") },
    r.films && { value: String(r.films), label: r.films === 1 ? t("film") : t("films") },
    r.episodes && { value: String(r.episodes), label: r.episodes === 1 ? t("episode") : t("episodes") },
    r.streak && { value: String(r.streak.days), label: t("days in a row") },
  ].filter((f): f is { value: string; label: string } => !!f);
  add(
    "summary", "mustard", kicker("matinee"), big(t("My {year}", { year: r.year })), covers.length > 0 && { type: "posters", items: covers.slice(0, 3).map((c) => ({ path: c.poster, title: "" })) }, { type: "stats", items: facts },
    r.genres.length > 0 && small([r.genres[0].name, r.moods[0] && mood(r.moods[0].emoji)].filter(Boolean).join(" · ")),
  );
  return slides;
}

/** Everything a screen says, for people who can't see the picture. */
export const spoken = (slide: Slide) =>
  slide.blocks
    .flatMap((b): string[] => {
      if ("text" in b) return [b.text];
      if (b.type === "months") return b.values.flatMap((n, i) => (n ? [`${b.names[i]} ${n}`] : []));
      return b.items.map((i) => ("value" in i ? `${i.label} ${i.value}` : [i.title, i.caption].filter(Boolean).join(" ")));
    })
    .filter(Boolean)
    .join(". ");
