// What people do with titles: log, unsee, list, rate. Every action ends with fresh data on screen.
import { createSignal, flush, snapshot } from "solid-js";
import { ApiError, api, type LogInput } from "../lib/api";
import { createAutosave } from "../lib/autosave";
import { finishedParts, hasDetails, hasEarlierUnseen, hasUnseen } from "../lib/diary";
import { episodeCode, partName, today } from "../lib/format";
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

/** new: not in the diary yet, only saved on request. whole: a season or show with unseen episodes, marked along if true. */
type Open = { entry: Entry; new?: boolean; whole?: boolean };
export const [openEntry, setOpenEntry] = createSignal<Open | null>(null);
export const [sheetOpen, setSheetOpen] = createSignal(false);

let edited = false;
export const entrySave = createAutosave<EntryEdit>(async (patch) => {
  edited = true;
  await api.editEntry((openEntry() as Open).entry.id, patch);
});

function show(open: Open) {
  entrySave.reset();
  edited = false;
  meta.reload(); // earlier values of the custom fields
  setOpenEntry(open);
  setSheetOpen(true);
}

export const editEntry = (entry: Entry) => show({ entry: snapshot(entry) });

/** The form for something that isn't in the diary yet. */
export function draftEntry(card: Card, part: Partial<Pick<Entry, "season" | "episode" | "episode_title" | "date">> = {}, whole?: boolean) {
  const entry = { id: 0, title: snapshot(card), season: null, episode: null, episode_title: null, date: today(), rating: null, moods: [], note: "", tags: [], fields: {}, source: "manual" };
  show({ entry: { ...entry, ...part }, new: true, whole });
}

export function changeEntry(patch: EntryEdit, wait = 0) {
  setOpenEntry((o) => o && { ...o, entry: { ...o.entry, ...patch } });
  if (!openEntry()?.new) entrySave.change(patch, wait);
}

export const markWhole = (whole: boolean) => setOpenEntry((o) => o && { ...o, whole });

/** A tag that is still being typed counts. */
function finishTyping() {
  (document.activeElement as HTMLElement | null)?.blur();
  flush();
}

export async function closeEntry() {
  finishTyping();
  setSheetOpen(false);
  const open = openEntry();
  if (open?.new) {
    if (!hasDetails(open.entry)) return;
    const sure = await ask({ title: t("Discard this entry?"), text: t("Your rating, moods and note will be gone too."), actions: [{ label: t("Discard"), value: "yes", danger: true }] });
    if (!sure) setSheetOpen(true);
    return;
  }
  await entrySave.flush();
  if (entrySave.status() === "error") notify(t("Your last change isn't saved"), { label: t("Try again"), run: () => entrySave.flush().then(reloadShown) });
  if (edited) reloadShown();
}

export async function saveEntry() {
  finishTyping();
  const { entry, whole } = openEntry() as Open;
  const { title, date, rating, moods, note, tags, fields } = entry;
  try {
    await api.log({ ...place(entry.season, entry.episode), title: title.id, date, rating, moods, note, tags, fields, previous: whole });
    navigator.vibrate?.(12);
    setSheetOpen(false);
    reloadShown();
  } catch (e) {
    complain(e);
  }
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
    await api.log({ ...place(entry.season, entry.episode), title: entry.title.id, date: entry.date });
  } catch (e) {
    complain(e);
  }
  reloadShown();
}

/* Logging */

const place = (season: number | null, episode: number | null = null) => ({ season: season ?? undefined, episode: episode ?? undefined });

/** One tap for an episode. What there is to say about it can wait. */
async function tick(input: LogInput) {
  try {
    const { entry } = await api.log({ date: today(), ...input });
    navigator.vibrate?.(12);
    const asked = api.title(entry.title.id).catch(() => null); // only for an offer, so no complaint; first, the message waits for it
    reloadShown();
    const title = await asked;
    const [part] = title ? finishedParts(title, entry) : [];
    if (part !== undefined) notify(t("Season finished: rate it too?"), { label: partName(part), run: () => draftEntry(entry.title, { season: part }) });
    else notify(t("{episode} is in your diary", { episode: episodeCode(entry.season ?? 0, entry.episode ?? 0) }), { label: t("Rate or comment"), run: () => editEntry(entry) });
  } catch (e) {
    complain(e);
  }
}

/** A whole season, or the whole show without one. Hardly anyone sees it in a day, so it starts without a date. */
export const logWhole = (title: Title, season: number | null = null) => draftEntry(title, { season, date: null }, hasUnseen(title.seasons, season) || undefined);
export const logNext = (id: string, season: number, episode: number) => tick({ title: id, season, episode });

/** An episode's own entry, or a new one when it was only ticked off or not even that. */
export function commentEpisode(title: Title, season: number, episode: Episode) {
  const entry = title.entries.find((e) => e.season === season && e.episode === episode.n);
  if (entry) editEntry(entry);
  else draftEntry(title, { season, episode: episode.n, episode_title: episode.title, date: episode.seen ? null : today() });
}

/** Logs a card from a list: a film with its form, a show with its next unseen episode. */
export async function logCard(card: Card) {
  if (card.kind === "movie") return draftEntry(card);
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
  await tick({ title: id, season, episode, previous });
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
