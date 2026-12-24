// Diary entries arranged by day and month.
import { isoDate } from "./format";
import type { Card, Entry, Episode, Season, Title } from "./types";

/** One film, or every episode of one show watched on that day, newest first. */
export type Group = { key: string; title: Card; entries: Entry[] };
export type Day = { date: string | null; groups: Group[] };

/** Days in the order the entries come in. Films never share a group: two entries are two viewings. */
export function groupDays(entries: Entry[]): Day[] {
  const days: Day[] = [];
  for (const entry of entries) {
    let day = days.at(-1);
    if (!day || day.date !== entry.date) days.push((day = { date: entry.date, groups: [] }));
    const same = entry.episode !== null && day.groups.find((g) => g.title.id === entry.title.id && g.entries[0].episode !== null);
    if (same) same.entries.push(entry);
    else day.groups.push({ key: String(entry.id), title: entry.title, entries: [entry] });
  }
  return days;
}

/** "1–3, 5" for the episodes of one season, whatever order they were logged in. */
export function episodeRange(numbers: number[]) {
  const runs: [number, number][] = [];
  for (const n of [...new Set(numbers)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(", ");
}

/** The dates of a month (YYYY-MM) and how many cells stay empty before the first, weeks starting on Monday. */
export function monthDays(month: string) {
  const [year, m] = month.split("-").map(Number);
  const count = new Date(year, m, 0).getDate();
  return {
    empty: (new Date(year, m - 1, 1).getDay() + 6) % 7,
    dates: Array.from({ length: count }, (_, i) => isoDate(year, m, i + 1)),
  };
}

export function shiftMonth(month: string, by: number) {
  const [year, m] = month.split("-").map(Number);
  const moved = new Date(year, m - 1 + by, 1);
  return isoDate(moved.getFullYear(), moved.getMonth() + 1, 1).slice(0, 7);
}

/** Whether earlier aired episodes are still unseen. Specials (season 0) stand outside the order. */
export function hasEarlierUnseen(seasons: Season[], current: Episode[], season: number, episode: number) {
  if (season === 0) return false;
  return (
    seasons.some((s) => s.n > 0 && s.n < season && s.seen < s.aired) ||
    current.some((e) => e.n < episode && e.aired && !e.seen)
  );
}

/** Whether aired episodes of a season, or of the whole show, are still unseen. Specials don't count, as on the server. */
export const hasUnseen = (seasons: Season[], season: number | null = null) =>
  seasons.some((s) => s.n > 0 && (season === null || s.n === season) && s.seen < s.aired);

/** What the entry of a last episode has just finished and has no entry of its own yet: the season, and null for the show. */
export function finishedParts(title: Title, entry: Entry): (number | null)[] {
  const season = title.seasons.find((s) => s.n === entry.season);
  if (!season?.n || entry.episode !== season.episodes || season.seen < season.episodes) return [];
  const last = !hasUnseen(title.seasons) && title.seasons.every((s) => s.n <= season.n);
  return [season.n, ...(last ? [null] : [])].filter((n) => !title.entries.some((e) => e.episode === null && e.season === n));
}

/** True when deleting the entry would lose something the person typed or rated. */
export const hasDetails = (e: Entry) =>
  e.rating !== null || !!e.moods.length || !!e.note || !!e.tags.length || Object.values(e.fields).some(Boolean);
