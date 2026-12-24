// Dates, episode names and offers as text.
import { lang, t } from "./i18n";
import type { Card, Entry, Offer } from "./types";

/** Today where the person is, not in UTC. */
export function today(now = new Date()) {
  return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export const isoDate = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const local = (iso: string) => new Date(`${iso}T12:00`); // noon: no time zone moves it to another day

export const formatDate = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(lang() === "de" ? "de" : "en-GB", options).format(local(iso));

export function longDate(iso: string) {
  const sameYear = iso.slice(0, 4) === today().slice(0, 4);
  return formatDate(iso, { day: "numeric", month: "long", year: sameYear ? undefined : "numeric" });
}

export const episodeCode = (season: number, episode: number) => t("S{s} E{e}", { s: season, e: episode });

/** What an entry without an episode stands for: null is the whole show, 0 are the specials. */
export function partName(season: number | null) {
  if (season === null) return t("Whole show");
  return season === 0 ? t("Specials") : t("Season {n}", { n: season });
}

export function entryLine(entry: Entry) {
  if (entry.title.kind === "movie") return "";
  if (entry.season === null || entry.episode === null) return partName(entry.season);
  return [episodeCode(entry.season, entry.episode), entry.episode_title].filter(Boolean).join(" · ");
}

export function runtimeText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  if (!hours) return t("{m} min", { m: minutes });
  return minutes % 60 ? t("{h} h {m} min", { h: hours, m: minutes % 60 }) : t("{h} h", { h: hours });
}

export function cardLine(card: Card) {
  return [card.year, card.runtime && runtimeText(card.runtime), ...card.genres.slice(0, 3)].filter(Boolean).join(" · ");
}

/** What an offer is, in words that don't promise more than it holds. */
export function offerNote(offer: Offer) {
  if (offer.type === "rent") return t("Rent");
  if (offer.type === "buy") return t("Buy");
  if (offer.type === "search") return t("Not in your library yet");
  if (offer.type === "library") return t("In your library");
  if (offer.type === "free") return t("Free");
  return offer.mine ? t("In your subscriptions") : t("Not in your subscriptions");
}

export function listNames(names: string[]) {
  return new Intl.ListFormat(lang(), { type: "conjunction" }).format(names);
}
