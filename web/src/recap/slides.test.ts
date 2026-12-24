import { flush } from "solid-js";
import { beforeEach, expect, test } from "vitest";
import { createFake } from "../../e2e/fake-api";
import { setLang } from "../lib/i18n";
import type { Recap } from "../lib/types";
import { wrap } from "./draw";
import { slidesOf, spoken } from "./slides";

const recap = (year = new Date().getFullYear()) => createFake()("GET", `/api/recap/${year}`, {}).body as Recap;
const moods = [{ emoji: "🥰", label: "Heartwarming" }];

beforeEach(() => {
  setLang("en");
  flush();
});

test("a full year has every screen, and the quote is on its own only", () => {
  const slides = slidesOf(recap(), "stars", moods);
  expect(slides.map((s) => s.id)).toEqual(["start", "total", "months", "top", "genres", "moods", "day", "streak", "show", "longest", "people", "ends", "quote", "summary"]);
  expect(slides.filter((s) => spoken(s).includes("broke my heart")).map((s) => s.id)).toEqual(["quote"]);
  expect(spoken(slides[1])).toBe("All together. 199 hours. 84\u00a0films · 6\u00a0shows · 52\u00a0episodes. That's 8 whole days on the sofa. Without getting up.");
  expect(spoken(slides[3])).toContain("★ 4.5");
  setLang("de");
  flush();
  expect(spoken(slidesOf(recap(), "stars", moods)[5])).toContain("🥰 Warm");
  expect(spoken(slidesOf(recap(), "stars", moods)[3])).toContain("★ 4,5");
});

test("one film is enough for a recap", () => {
  const r = recap();
  const { title } = r.first;
  const one: Recap = { ...r, films: 1, shows: 0, episodes: 0, minutes: 0, months: [1, ...Array(11).fill(0)], top: [], genres: [], moods: [], change: { genre: null, mood: null }, busiest: null, streak: null, show: null, longest: { title, minutes: 90 }, last: r.first, people: [], quote: null };
  const slides = slidesOf(one, "ten", moods);
  expect(slides.map((s) => s.id)).toEqual(["start", "total", "summary"]);
  expect(spoken(slides[1])).toBe("All together. 1 title");
});

test("lines break between words, and a word too long gets its own", () => {
  const measure = (s: string) => s.length;
  expect(wrap("a bc def", 4, measure)).toEqual(["a bc", "def"]);
  expect(wrap("a verylongword b", 5, measure)).toEqual(["a", "verylongword", "b"]);
});
