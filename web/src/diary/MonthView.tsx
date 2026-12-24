// One month as a calendar of posters, with the chosen day's entries next to it.
import { createMemo, createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import { monthDays, shiftMonth } from "../lib/diary";
import { formatDate, today } from "../lib/format";
import { t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { Entry } from "../lib/types";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { imageUrl } from "../ui/Poster";
import { Timeline } from "./Timeline";

// kept while you look at a title and come back
export const [month, setMonth] = createSignal(today().slice(0, 7));

export function MonthView(props: { user?: number }) {
  return (
    <>
      <div class="month-bar">
        <button type="button" class="round" aria-label={t("Previous month")} onClick={() => setMonth(shiftMonth(month(), -1))}>
          <Icon name="back" />
        </button>
        <h2 aria-live="polite">{formatDate(`${month()}-01`, { month: "long", year: "numeric" })}</h2>
        <button type="button" class="round" aria-label={t("Next month")} disabled={month() >= today().slice(0, 7)} onClick={() => setMonth(shiftMonth(month(), 1))}>
          <Icon name="next" />
        </button>
      </div>
      <Show keyed when={month()}>
        {(m) => <Month month={m} user={props.user} />}
      </Show>
    </>
  );
}

function Month(props: { month: string; user?: number }) {
  const load = useLoad(createLoad(() => api.diary({ month: props.month, user: props.user })));
  const [chosen, setChosen] = createSignal("");
  const byDate = createMemo(() => Map.groupBy(load.data?.entries ?? [], (e) => e.date ?? ""));
  const days = createMemo(() => monthDays(props.month));
  const weekdays = () => monthDays("2024-01").dates.slice(0, 7).map((d) => formatDate(d, { weekday: "short" })); // starts on a Monday

  return (
    <div class="month">
      <div class="calendar" role="group" aria-label={t("Calendar")}>
        <For each={weekdays()}>{(name) => <span class="weekday muted">{name}</span>}</For>
        <For each={days().dates}>
          {(date) => (
            <div style={{ "grid-column-start": date.endsWith("-01") ? String(days().empty + 1) : "auto" }}>
              <Show when={byDate().get(date)} fallback={<span class={["cell", { now: date === today() }]}>{Number(date.slice(8))}</span>}>
                {(entries) => <Cell date={date} entries={entries()} chosen={chosen() === date} onChoose={() => setChosen(chosen() === date ? "" : date)} />}
              </Show>
            </div>
          )}
        </For>
      </div>
      <div class="month-day">
        <Loaded from={load}>
          {(data) => (
            <Show
              when={byDate().get(chosen())}
              fallback={<p class="muted">{data().entries.length ? t("Choose a day to see its entries.") : t("Nothing logged this month.")}</p>}
            >
              {(entries) => <Timeline entries={entries()} readOnly={props.user !== undefined} />}
            </Show>
          )}
        </Loaded>
      </div>
    </div>
  );
}

function Cell(props: { date: string; entries: Entry[]; chosen: boolean; onChoose: () => void }) {
  const label = () => [formatDate(props.date, { day: "numeric", month: "long" }), ...new Set(props.entries.map((e) => e.title.title))].join(", ");
  return (
    <button type="button" class={["cell", "filled", { now: props.date === today() }]} aria-label={label()} aria-pressed={props.chosen ? "true" : "false"} onClick={() => props.onChoose()}>
      <Show when={props.entries[0].title.poster}>{(path) => <img src={imageUrl("w185", path())} alt="" loading="lazy" />}</Show>
      <em>{Number(props.date.slice(8))}</em>
      <Show when={props.entries.length > 1}>
        <b>+{props.entries.length - 1}</b>
      </Show>
    </button>
  );
}
