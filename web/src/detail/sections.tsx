import { For, Show } from "solid-js";
import { EntryText } from "../diary/Timeline";
import { longDate } from "../lib/format";
import { t } from "../lib/i18n";
import type { Entry, Title } from "../lib/types";
import { editEntry } from "../state/actions";
import { Icon } from "../ui/Icon";
import { imageUrl } from "../ui/Poster";

const FEW = 3;

export function Entries(props: { title: Title }) {
  return (
    <Show when={props.title.entries.length}>
      <section>
        <h2>{t("Your entries")}</h2>
        <EntryList entries={props.title.entries.slice(0, FEW)} />
        <Show when={props.title.entries.length > FEW}>
          <details class="more">
            <summary>
              {t("{n} more", { n: props.title.entries.length - FEW })}
              <Icon name="down" />
            </summary>
            <EntryList entries={props.title.entries.slice(FEW)} />
          </details>
        </Show>
      </section>
    </Show>
  );
}

function EntryList(props: { entries: Entry[] }) {
  return (
    <ul class="own">
      <For each={props.entries}>
        {(entry) => (
          <li>
            <button type="button" class="card entry-text" title={t("Edit")} onClick={() => editEntry(entry)}>
              <strong>{entry.date ? longDate(entry.date) : t("No date")}</strong>
              <EntryText entry={entry} />
              <Icon name="edit" />
            </button>
          </li>
        )}
      </For>
    </ul>
  );
}

export function Overview(props: { title: Title }) {
  return (
    <Show when={props.title.overview}>
      <section>
        <h2>{t("Story")}</h2>
        <p class="prose">{props.title.overview}</p>
        <Show when={props.title.original && props.title.original !== props.title.title}>
          <p class="muted small">{t("Original title: {title}", { title: props.title.original })}</p>
        </Show>
      </section>
    </Show>
  );
}

export function Cast(props: { title: Title }) {
  return (
    <Show when={props.title.cast.length}>
      <section>
        <h2>{t("Cast")}</h2>
        <ul class="cast">
          <For each={props.title.cast}>
            {(person) => (
              <li>
                <span class="face" aria-hidden="true">
                  <Show when={person.photo} fallback={person.name.slice(0, 1)}>
                    {(photo) => <img src={imageUrl("w185", photo())} alt="" loading="lazy" />}
                  </Show>
                </span>
                <span>
                  <strong>{person.name}</strong>
                  <small class="muted">{person.role}</small>
                </span>
              </li>
            )}
          </For>
        </ul>
      </section>
    </Show>
  );
}
