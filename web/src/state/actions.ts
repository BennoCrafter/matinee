// What people do with titles: log, unsee, list, rate. Every action ends with fresh data on screen.
import { createSignal, snapshot } from "solid-js";
import { ApiError, api, type LogInput } from "../lib/api";
import { createAutosave } from "../lib/autosave";
import { finishedParts, hasDetails, hasEarlierUnseen, hasUnseen } from "../lib/diary";
import { today } from "../lib/format";
import { t } from "../lib/i18n";
import { createLoad, reloadShown } from "../lib/load";
import type { Card, Entry, EntryEdit, Episode, Season, Title } from "../lib/types";
import { ask } from "../ui/Ask";
import { notify } from "../ui/Capsule";
import { meta } from "./session";

export const home = createLoad(api.home);
export const watchlist = createLoad(api.watchlist);
export const lists = createLoad(api.lists);

const complain = (e: unknown) => notify((e as Error).message);

/** Has the language model pick for tonight again. */
export async function chooseTonight() {
  try {
    await api.chooseTonight();
    await home.reload();
  } catch (e) {
    complain(e);
  }
}

/* The entry sheet */

type Open = { entry: Entry; fresh: boolean };
export const [openEntry, setOpenEntry] = createSignal<Open | null>(null);
export const [sheetOpen, setSheetOpen] = createSignal(false);
/** Seasons, or null for the show, that the episode in the sheet has just finished. */
export const [finished, setFinished] = createSignal<(number | null)[]>([]);

let edited = false;
export const entrySave = createAutosave<EntryEdit>(async (patch) => {
  edited = true;
  await api.editEntry((openEntry() as Open).entry.id, patch);
});

export function editEntry(entry: Entry, fresh = false) {
  entrySave.reset();
  edited = false;
  meta.reload(); // earlier values of the custom fields
  setFinished([]);
  setOpenEntry({ entry: snapshot(entry), fresh });
  setSheetOpen(true);
}

export function changeEntry(patch: EntryEdit, wait = 0) {
  setOpenEntry((o) => o && { ...o, entry: { ...o.entry, ...patch } });
  entrySave.change(patch, wait);
}

export async function closeEntry() {
  (document.activeElement as HTMLElement | null)?.blur(); // a tag that is still being typed counts
  setSheetOpen(false);
  await entrySave.flush();
  if (entrySave.status() === "error") notify(t("Your last change isn't saved"), { label: t("Try again"), run: () => entrySave.flush().then(reloadShown) });
  if (edited) reloadShown();
}

export async function deleteEntry(entry: Entry) {
  const losing = hasDetails(entry);
  if (losing && !(await ask({ title: t("Delete this entry?"), text: t("Your rating, moods and note will be gone too."), actions: [{ label: t("Delete entry"), value: "delete", danger: true }] }))) return;
  entrySave.reset();
  setSheetOpen(false);
  try {
    await api.deleteEntry(entry.id);
    if (!losing) notify(t("Entry deleted"), { label: t("Undo"), run: () => restore(entry) });
  } catch (e) {
    complain(e);
  }
  reloadShown();
}

async function restore(entry: Entry) {
  try {
    const { entry: again } = await api.log({ ...place(entry.season, entry.episode), title: entry.title.id, date: entry.date ?? undefined });
    if (!entry.date) await api.editEntry(again.id, { date: null });
  } catch (e) {
    complain(e);
  }
  reloadShown();
}

/* Logging */

const place = (season: number | null, episode: number | null = null) => ({ season: season ?? undefined, episode: episode ?? undefined });

async function log(input: LogInput) {
  try {
    const { entry } = await api.log({ date: today(), ...input });
    navigator.vibrate?.(12);
    editEntry(entry, true);
    reloadShown();
    if (entry.episode !== null) offerFinished(entry);
  } catch (e) {
    complain(e);
  }
}

async function offerFinished(entry: Entry) {
  const title = await api.title(entry.title.id).catch(() => null); // only an offer, so no complaint
  if (title && openEntry()?.entry.id === entry.id) setFinished(finishedParts(title, entry));
}

/** From the sheet of the last episode on to an entry for its season or show. */
export async function logFinished(season: number | null) {
  (document.activeElement as HTMLElement | null)?.blur(); // a tag that is still being typed counts
  await entrySave.flush();
  const open = openEntry();
  if (!open || entrySave.status() === "error") return; // the sheet says so and offers to try again
  const rest = finished().filter((part) => part !== season);
  await log({ title: open.entry.title.id, ...place(season) });
  if (openEntry()?.entry.id !== open.entry.id) setFinished(rest);
}

/** A whole season, or the whole show without one. */
export async function logWhole(title: Title, season: number | null = null) {
  let previous = false;
  if (hasUnseen(title.seasons, season)) {
    const answer = await ask({
      title: t("Mark all episodes as seen too?"),
      actions: [
        { label: t("Mark all"), value: "all" },
        { label: t("Only the entry"), value: "one" },
      ],
    });
    if (!answer) return;
    previous = answer === "all";
  }
  await log({ title: title.id, ...place(season), ...(previous ? { previous } : {}) });
}

export const logFilm = (id: string) => log({ title: id });
export const logNext = (id: string, season: number, episode: number) => log({ title: id, season, episode });

/** Logs a card from a list: a film as it is, a show with its next unseen episode. */
export async function logCard(card: Card) {
  if (card.kind === "movie") return logFilm(card.id);
  try {
    const { next } = await api.title(card.id);
    if (next) await logNext(card.id, next.season, next.episode);
    else notify(t("You're all caught up"));
  } catch (e) {
    complain(e);
  }
}

export async function logEpisode(id: string, seasons: Season[], current: Episode[], season: number, episode: number) {
  let previous = false;
  if (hasEarlierUnseen(seasons, current, season, episode)) {
    const answer = await ask({
      title: t("Mark the earlier episodes as seen too?"),
      actions: [
        { label: t("All up to here"), value: "all" },
        { label: t("Only this one"), value: "one" },
      ],
    });
    if (!answer) return;
    previous = answer === "all";
  }
  await log({ title: id, season, episode, ...(previous ? { previous } : {}) });
}

/** Without an episode this is about the whole season. */
export async function setSeen(title: string, seen: boolean, season: number, episode?: number) {
  const input = { title, season, seen, ...(episode === undefined ? {} : { episode }) };
  try {
    await api.seen(input);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 409)) return complain(e);
    const loses = e.data.loses ?? 1;
    const sure = await ask({
      title: episode === undefined ? t("Mark the season as unseen?") : t("Mark the episode as unseen?"),
      text: loses === 1 ? t("This also deletes a diary entry with your rating, moods or notes.") : t("This also deletes {n} diary entries with your ratings, moods or notes.", { n: loses }),
      actions: [{ label: t("Mark as unseen"), value: "yes", danger: true }],
    });
    if (!sure) return;
    try {
      await api.seen({ ...input, force: true });
    } catch (again) {
      complain(again);
    }
  }
  await reloadShown();
}

/** Answers whether it worked, so a button can take its new state back. */
async function saved(request: Promise<unknown>) {
  try {
    await request;
    reloadShown();
    return true;
  } catch (e) {
    complain(e);
    return false;
  }
}

export const setListed = (id: string, on: boolean) => saved(api.bookmark(id, on));
export const putOnList = (list: number, id: string, on: boolean) => saved(api.putOnList(list, id, on));

const wanted = new Map<string, number | null>();
let rating: Promise<unknown> = Promise.resolve();

/** Rates a show or a season. One request at a time, or two could both start an entry; only the newest value counts. */
export function rate(id: string, value: number | null, season?: number) {
  const key = `${id} ${season}`;
  wanted.set(key, value);
  rating = rating.then(async () => {
    const next = wanted.get(key);
    if (next === undefined) return; // went out with an earlier one
    wanted.delete(key);
    try {
      const { entry } = await api.rate(id, next, season);
      notify(next ? t("Rating saved") : t("Rating removed"), { label: t("Add a note"), run: () => editEntry(entry) });
    } catch (e) {
      complain(e);
    }
    if (!wanted.size) await reloadShown();
  });
}
