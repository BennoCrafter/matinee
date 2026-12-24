import { expect, test } from "vitest";
import { episodeRange, finishedParts, groupDays, hasDetails, hasEarlierUnseen, hasUnseen, monthDays, shiftMonth } from "./diary";
import type { Card, Entry, Episode, Season, Title } from "./types";

let id = 1;
const entry = (title: string, date: string | null, episode: number | null = null): Entry => ({
  id: id++,
  title: { id: title } as Card,
  season: episode === null ? null : 1,
  episode,
  episode_title: null,
  date,
  rating: null,
  moods: [],
  note: "",
  tags: [],
  fields: {},
  source: "manual",
});

test("episodes of one show on one day share a group, films and other days don't", () => {
  const days = groupDays([
    entry("tv-1", "2026-12-02", 3),
    entry("movie-1", "2026-12-02"),
    entry("tv-1", "2026-12-02", 2),
    entry("movie-1", "2026-12-02"),
    entry("tv-1", "2026-12-01", 1),
    entry("movie-2", null),
  ]);
  expect(days.map((d) => [d.date, d.groups.map((g) => g.entries.length)])).toEqual([
    ["2026-12-02", [2, 1, 1]],
    ["2026-12-01", [1]],
    [null, [1]],
  ]);
});

test("episode numbers read as ranges", () => {
  expect(episodeRange([5, 3, 2, 1, 3])).toBe("1–3, 5");
  expect(episodeRange([7])).toBe("7");
});

test("months start on Monday and roll over the year", () => {
  expect(monthDays("2026-02")).toMatchObject({ empty: 6 }); // 1 February 2026 is a Sunday
  expect(monthDays("2028-02").dates).toHaveLength(29);
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  expect(shiftMonth("2026-01", -1)).toBe("2025-12");
});

test("earlier unseen episodes: this season, seasons before, never specials or unaired ones", () => {
  const season = (n: number, aired: number, seen: number) => ({ n, aired, seen }) as Season;
  const episode = (n: number, seen: boolean, aired = true) => ({ n, seen, aired }) as Episode;
  const seen = [episode(1, true), episode(2, true), episode(3, false)];
  expect(hasEarlierUnseen([season(1, 3, 2)], seen, 1, 3)).toBe(false);
  expect(hasEarlierUnseen([season(1, 3, 1)], [episode(1, true), episode(2, false), episode(3, false)], 1, 3)).toBe(true);
  expect(hasEarlierUnseen([season(1, 8, 7), season(2, 3, 2)], seen, 2, 3)).toBe(true);
  expect(hasEarlierUnseen([season(0, 5, 0), season(1, 3, 2)], seen, 1, 3)).toBe(false);
  expect(hasEarlierUnseen([season(0, 5, 0), season(1, 3, 0)], [episode(1, false), episode(2, false)], 0, 2)).toBe(false);
  expect(hasEarlierUnseen([], [episode(1, false, false), episode(2, false)], 1, 2)).toBe(false);
});

test("an entry has details once anything was typed or rated", () => {
  const plain = entry("movie-1", "2026-12-01");
  expect(hasDetails(plain)).toBe(false);
  expect(hasDetails({ ...plain, fields: { who: "" } })).toBe(false);
  expect(hasDetails({ ...plain, fields: { who: "Joba" } })).toBe(true);
  expect(hasDetails({ ...plain, rating: 1 })).toBe(true);
});

test("unseen episodes of a season or a whole show, specials aside", () => {
  const seasons = [{ n: 0, aired: 2, seen: 0 }, { n: 1, aired: 5, seen: 5 }, { n: 2, aired: 3, seen: 1 }] as Season[];
  expect([0, 1, 2, null].map((n) => hasUnseen(seasons, n))).toEqual([false, false, true, true]);
});

test("the last episode finishes its season, and the show with its last season", () => {
  const title = (seen: number, more: Partial<Season>[] = [], entries: Entry[] = []) =>
    ({ seasons: [{ n: 0, episodes: 2, aired: 2, seen: 0 }, { n: 1, episodes: 3, aired: 3, seen }, ...more], entries }) as Title;
  const whole = { ...entry("tv-1", "2026-12-01"), season: 1 };
  expect(finishedParts(title(3), entry("tv-1", null, 3))).toEqual([1, null]);
  expect(finishedParts(title(3, [{ n: 2, episodes: 4, aired: 0, seen: 0 }]), entry("tv-1", null, 3))).toEqual([1]);
  expect(finishedParts(title(3, [], [whole]), entry("tv-1", null, 3))).toEqual([null]);
  expect(finishedParts(title(2), entry("tv-1", null, 3))).toEqual([]); // an earlier one is missing
  expect(finishedParts(title(3), entry("tv-1", null, 2))).toEqual([]);
  expect(finishedParts(title(3), whole)).toEqual([]);
});
