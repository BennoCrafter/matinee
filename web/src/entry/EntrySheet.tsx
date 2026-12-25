// A diary entry: a new one is saved with a button, one that is in the diary saves itself. Everything is optional.
import { For, Show } from "solid-js";
import { entryLine, today } from "../lib/format";
import { known, t } from "../lib/i18n";
import { changeEntry, closeEntry, deleteEntry, entrySave, markWhole, openEntry, saveEntry, sheetOpen } from "../state/actions";
import { meta, settings } from "../state/session";
import { createBusy } from "../ui/buttons";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { Poster, TitleLink } from "../ui/Poster";
import { RatingInput } from "../ui/Rating";
import { Switch } from "../ui/Switch";
import type { Entry } from "../lib/types";
import { TagInput } from "./TagInput";

const TYPING = 600; // ms without a key before text is saved

export function EntrySheet() {
  return (
    <Dialog open={sheetOpen()} onClose={closeEntry} label={t("Diary entry")} class="sheet">
      <Show when={openEntry()?.entry}>{(entry) => <Sheet entry={entry()} />}</Show>
    </Dialog>
  );
}

function Sheet(props: { entry: Entry }) {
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
  const { busy, run } = createBusy();
  let lastDate = today(); // comes back when the switch is turned on again

  return (
    <>
      <header class="sheet-head">
        <TitleLink card={props.entry.title} label={t("Open {title}", { title: props.entry.title.title })} class="sheet-poster" onOpen={closeEntry}>
          <Poster card={props.entry.title} size="w185" />
        </TitleLink>
        <div>
          <h2>
            <TitleLink card={props.entry.title} onOpen={closeEntry}>
              {props.entry.title.title}
            </TitleLink>
          </h2>
          <p class="muted small">{entryLine(props.entry)}</p>
        </div>
        <button type="button" class="round" aria-label={t("Close")} onClick={closeEntry}>
          <Icon name="close" />
        </button>
      </header>

      <div class="when">
        <Switch on={props.entry.date !== null} onChange={(on) => changeEntry({ date: on ? lastDate : null })} label={t("Watched on")} hint={props.entry.date ? undefined : t("No date")} />
        <Show when={props.entry.date}>
          {(date) => (
            <input
              class="input"
              type="date"
              aria-label={t("Date")}
              max={today()}
              value={date()}
              // a half typed date reads as empty
              onInput={(e) => {
                const { value, validity } = e.currentTarget;
                if (value && validity.valid) changeEntry({ date: (lastDate = value) }, TYPING);
              }}
            />
          )}
        </Show>
        <Show when={openEntry()?.whole !== undefined}>
          <Switch on={!!openEntry()?.whole} onChange={markWhole} label={t("Mark all episodes as seen")} />
        </Show>
      </div>

      <RatingInput value={props.entry.rating} onRate={(rating) => changeEntry({ rating })} label={t("Rating")} />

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
        <Show
          when={openEntry()?.new}
          fallback={
            <>
              <button type="button" class="button text danger" onClick={() => deleteEntry(props.entry)}>
                {t("Delete entry")}
              </button>
              <SaveState />
              <button type="button" class="button" onClick={closeEntry}>
                {t("Done")}
              </button>
            </>
          }
        >
          <button type="button" class="button text" onClick={closeEntry}>
            {t("Cancel")}
          </button>
          <span />
          <button type="button" class={["button", { busy: busy() }]} onClick={() => run(saveEntry)}>
            {t("Save entry")}
          </button>
        </Show>
      </footer>
    </>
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
