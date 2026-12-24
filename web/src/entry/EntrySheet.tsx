// Opens right after logging. Everything here is optional and saves itself.
import { For, Show } from "solid-js";
import { entryLine, longDate, partName, today } from "../lib/format";
import { known, t } from "../lib/i18n";
import { changeEntry, closeEntry, deleteEntry, entrySave, finished, logFinished, openEntry, sheetOpen } from "../state/actions";
import { meta, settings } from "../state/session";
import { createBusy } from "../ui/buttons";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { Poster, TitleLink } from "../ui/Poster";
import { RatingInput } from "../ui/Rating";
import type { Entry } from "../lib/types";
import { TagInput } from "./TagInput";

const TYPING = 600; // ms without a key before text is saved

export function EntrySheet() {
  return (
    <Dialog open={sheetOpen()} onClose={closeEntry} label={t("Diary entry")} class="sheet">
      <Show when={openEntry()?.entry}>{(entry) => <Sheet entry={entry()} fresh={!!openEntry()?.fresh} />}</Show>
    </Dialog>
  );
}

function Sheet(props: { entry: Entry; fresh: boolean }) {
  const moods = () => {
    const own = settings().moods;
    // moods this entry has although the person removed them from their set later
    const old = props.entry.moods.filter((e) => !own.some((m) => m.emoji === e)).map((emoji) => ({ emoji, label: "" }));
    return [...own, ...old];
  };
  const toggleMood = (emoji: string) => {
    const on = props.entry.moods.includes(emoji);
    changeEntry({ moods: on ? props.entry.moods.filter((m) => m !== emoji) : [...props.entry.moods, emoji] });
  };
  const when = () => {
    const date = props.entry.date;
    if (!date) return t("Date unknown");
    return date === today() ? t("Watched today") : t("Watched on {date}", { date: longDate(date) });
  };

  return (
    <>
      <header class="sheet-head">
        <TitleLink card={props.entry.title} label={t("Open {title}", { title: props.entry.title.title })} class="sheet-poster" onOpen={closeEntry}>
          <Poster card={props.entry.title} size="w185" />
          <Show when={props.fresh && sheetOpen()}>
            <Stamp />
          </Show>
        </TitleLink>
        <div>
          <h2>
            <TitleLink card={props.entry.title} onOpen={closeEntry}>
              {props.entry.title.title}
            </TitleLink>
          </h2>
          <p class="muted small">{[entryLine(props.entry), when()].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" class="round" aria-label={t("Close")} onClick={closeEntry}>
          <Icon name="close" />
        </button>
      </header>

      <RatingInput value={props.entry.rating} onRate={(rating) => changeEntry({ rating })} label={t("Rating")} />

      <Finished />

      <div class="moods" role="group" aria-label={t("Moods")}>
        <For each={moods()} keyed={(m) => m.emoji}>
          {(m) => (
            <button type="button" aria-pressed={props.entry.moods.includes(m().emoji) ? "true" : "false"} onClick={() => toggleMood(m().emoji)}>
              <span>{m().emoji}</span>
              {known(m().label)}
            </button>
          )}
        </For>
      </div>

      <label class="labelled">
        {t("Note")}
        <textarea class="input" rows="2" value={props.entry.note} onInput={(e) => changeEntry({ note: e.currentTarget.value }, TYPING)} />
      </label>

      <TagInput tags={props.entry.tags} onChange={(tags) => changeEntry({ tags })} />

      <div class="pair">
        <label class="labelled">
          {t("Date")}
          <input
            class="input"
            type="date"
            max={today()}
            value={props.entry.date ?? ""}
            // a half typed date reads as empty: only a really emptied field means "no idea when"
            onInput={(e) => !e.currentTarget.validity.badInput && e.currentTarget.validity.valid && changeEntry({ date: e.currentTarget.value || null }, TYPING)}
          />
        </label>
        <For each={meta.data?.fields}>
          {(field) => (
            <label class="labelled">
              {known(field.label)}
              <input
                class="input"
                list={`suggest-${field.key}`}
                autocomplete="off"
                value={props.entry.fields[field.key] ?? ""}
                onInput={(e) => changeEntry({ fields: { ...props.entry.fields, [field.key]: e.currentTarget.value } }, TYPING)}
              />
              <datalist id={`suggest-${field.key}`}>
                <For each={field.suggest}>{(value) => <option value={value} />}</For>
              </datalist>
            </label>
          )}
        </For>
      </div>

      <footer class="sheet-foot">
        <button type="button" class="button text danger" onClick={() => deleteEntry(props.entry)}>
          {t("Delete entry")}
        </button>
        <SaveState />
        <button type="button" class="button" onClick={closeEntry}>
          {t("Done")}
        </button>
      </footer>
    </>
  );
}

/** Offered once, right after the last episode. */
function Finished() {
  const { busy, run } = createBusy();
  return (
    <Show when={finished().length}>
      <div class="finished" role="status">
        <span>{t("Season finished: rate it too?")}</span>
        <For each={finished()}>
          {(part) => (
            <button
              type="button"
              class={["button", "text", { busy: busy() }]}
              onClick={(e) => {
                const sheet = e.currentTarget.closest("dialog"); // this button is gone afterwards, the stars are next
                run(() => logFinished(part)).then(() => sheet?.querySelector<HTMLElement>(".rate input")?.focus());
              }}
            >
              {partName(part)}
            </button>
          )}
        </For>
      </div>
    </Show>
  );
}

function SaveState() {
  return (
    <span class="save-state muted small" role="status">
      <Show when={entrySave.status() === "error"} fallback={entrySave.status() === "saved" ? t("Saved") : ""}>
        <button type="button" class="button text danger" title={known(entrySave.error())} onClick={() => entrySave.flush()}>
          {t("Not saved, try again")}
        </button>
      </Show>
    </span>
  );
}

/** The poster gets punched like a ticket: a check that draws itself, with a few scraps of paper. */
function Stamp() {
  return (
    <span class="stamp" aria-hidden="true">
      <Icon name="check" />
      <For each={[0, 1, 2, 3, 4, 5, 6, 7]}>{(i) => <i style={{ "--turn": `${i * 45 + 12}deg`, "--far": `${i % 2 ? 26 : 36}px` }} />}</For>
    </span>
  );
}
