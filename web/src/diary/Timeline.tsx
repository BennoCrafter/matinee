// Diary entries by day. Several episodes of one show on one day share a row that opens.
import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import { episodeRange, groupDays, type Group } from "../lib/diary";
import { entryLine, formatDate, listNames, today } from "../lib/format";
import { known, t } from "../lib/i18n";
import type { Entry } from "../lib/types";
import { editEntry } from "../state/actions";
import { meta } from "../state/session";
import { Icon } from "../ui/Icon";
import { Poster, TitleLink } from "../ui/Poster";
import { Rating } from "../ui/Rating";

/** readOnly: somebody else's diary */
export function Timeline(props: { entries: Entry[]; readOnly?: boolean }) {
  return (
    <ol class="timeline">
      <For each={groupDays(props.entries)} keyed={(day) => day.date ?? ""}>
        {(day) => (
          <li class={["day", { undated: !day().date }]}>
            <DayLabel date={day().date} />
            <ul>
              <For each={day().groups} keyed={(g) => g.key}>
                {(group) => (
                  <li>
                    <Show when={group().entries.length > 1} fallback={<EntryRow entry={group().entries[0]} readOnly={props.readOnly} />}>
                      <EpisodesRow group={group()} readOnly={props.readOnly} />
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </li>
        )}
      </For>
    </ol>
  );
}

function DayLabel(props: { date: string | null }) {
  return (
    <Show when={props.date} fallback={<h2>{t("No date")}</h2>}>
      {(date) => (
        <time class="date" datetime={date()}>
          <b>{formatDate(date(), { day: "numeric" })}</b>
          <span>{formatDate(date(), { month: "short" })}</span>
          <Show when={date().slice(0, 4) !== today().slice(0, 4)}>
            <span>{date().slice(0, 4)}</span>
          </Show>
        </time>
      )}
    </Show>
  );
}

function EntryRow(props: { entry: Entry; readOnly?: boolean }) {
  return (
    <div class="entry">
      <TitleLink card={props.entry.title} label={t("Open {title}", { title: props.entry.title.title })}>
        <Poster card={props.entry.title} size="w185" />
      </TitleLink>
      <Tappable entry={props.entry} readOnly={props.readOnly}>
        <strong>{props.entry.title.title}</strong>
        <EntryText entry={props.entry} />
      </Tappable>
    </div>
  );
}

/** Edits your own entry; somebody else's is only text. */
function Tappable(props: { entry: Entry; readOnly?: boolean; children: JSX.Element }) {
  return (
    <Show when={!props.readOnly} fallback={<div class="entry-text">{props.children}</div>}>
      <button type="button" class="entry-text" title={t("Edit")} onClick={() => editEntry(props.entry)}>
        {props.children}
        <Icon name="edit" />
      </button>
    </Show>
  );
}

export function EntryText(props: { entry: Entry }) {
  const fields = () =>
    (meta.data?.fields ?? []).filter((f) => props.entry.fields[f.key]).map((f) => `${known(f.label)}: ${props.entry.fields[f.key]}`);
  return (
    <>
      <Show when={entryLine(props.entry)}>{(line) => <span class="muted small">{line()}</span>}</Show>
      <Show when={props.entry.rating || props.entry.moods.length}>
        <span class="feelings">
          <Show when={props.entry.rating}>{(rating) => <Rating value={rating()} />}</Show>
          <span>{props.entry.moods.join(" ")}</span>
        </span>
      </Show>
      <Show when={props.entry.note}>{(note) => <span class="note small">{note()}</span>}</Show>
      <Show when={props.entry.tags.length || fields().length}>
        <span class="muted small">{[...props.entry.tags.map((tag) => `#${tag}`), ...fields()].join(" · ")}</span>
      </Show>
    </>
  );
}

function EpisodesRow(props: { group: Group; readOnly?: boolean }) {
  const summary = () => {
    const seasons = Map.groupBy(props.group.entries, (e) => e.season ?? 0);
    return listNames([...seasons].map(([season, entries]) => t("S{s} E{e}", { s: season, e: episodeRange(entries.map((e) => e.episode as number)) })));
  };
  const moods = () => [...new Set(props.group.entries.flatMap((e) => e.moods))].join(" ");
  return (
    <div class="entry">
      <TitleLink card={props.group.title} label={t("Open {title}", { title: props.group.title.title })}>
        <Poster card={props.group.title} size="w185" />
      </TitleLink>
      <details class="episodes-group">
        <summary>
          <span class="entry-text">
            <strong>{props.group.title.title}</strong>
            <span class="muted small">{[summary(), t("{n} episodes", { n: props.group.entries.length })].join(" · ")}</span>
            <Show when={moods()}>{(m) => <span class="feelings">{m()}</span>}</Show>
          </span>
          <Icon name="down" />
        </summary>
        <ul>
          <For each={props.group.entries}>
            {(entry) => (
              <li>
                <Tappable entry={entry} readOnly={props.readOnly}>
                  <EntryText entry={entry} />
                </Tappable>
              </li>
            )}
          </For>
        </ul>
      </details>
    </div>
  );
}
