import { createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import { monthDays } from "../lib/diary";
import { formatDate, today } from "../lib/format";
import { t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";

const thisYear = () => Number(today().slice(0, 4));
// kept while you look at a month or the recap and come back
const [year, setYear] = createSignal(thisYear());

const entries = (n: number) => (n === 1 ? t("1 entry") : t("{n} entries", { n }));

export function YearView(props: { user?: number; onMonth: (month: string) => void }) {
  return (
    <>
      <div class="month-bar year-bar">
        <button type="button" class="round" aria-label={t("Previous year")} onClick={() => setYear(year() - 1)}>
          <Icon name="back" />
        </button>
        <h2 aria-live="polite">{year()}</h2>
        <button type="button" class="round" aria-label={t("Next year")} disabled={year() >= thisYear()} onClick={() => setYear(year() + 1)}>
          <Icon name="next" />
        </button>
      </div>
      <Show keyed when={year()}>
        {(y) => <Year year={y} user={props.user} onMonth={props.onMonth} />}
      </Show>
    </>
  );
}

function Year(props: { year: number; user?: number; onMonth: (month: string) => void }) {
  const load = useLoad(createLoad(() => api.year(props.year, props.user)));
  const months = Array.from({ length: 12 }, (_, i) => `${props.year}-${String(i + 1).padStart(2, "0")}`).filter((m) => m <= today().slice(0, 7));
  return (
    <Loaded from={load}>
      {(data) => {
        const total = () => Object.values(data().days).reduce((sum, n) => sum + n, 0);
        return (
          <>
            <Show
              when={total()}
              fallback={
                <p class="muted year-line">
                  {t("Nothing logged this year.")}
                  <For each={data().years.filter((y) => y !== props.year).slice(0, 6)}>
                    {(y) => (
                      <button type="button" class="button quiet" onClick={() => setYear(y)}>
                        {y}
                      </button>
                    )}
                  </For>
                </p>
              }
            >
              <p class="year-line">
                <span class="muted">{entries(total())}</span>
                <Show when={props.user === undefined}>
                  <a class="button" href={`/recap/${props.year}`}>
                    <Icon name="play" />
                    {t("Your {year}", { year: props.year })}
                  </a>
                </Show>
              </p>
            </Show>
            <div class="year">
              <For each={months}>{(month) => <Month month={month} days={data().days} onChoose={() => props.onMonth(month)} />}</For>
            </div>
          </>
        );
      }}
    </Loaded>
  );
}

function Month(props: { month: string; days: Record<string, number>; onChoose: () => void }) {
  const { empty, dates } = monthDays(props.month);
  const name = () => formatDate(`${props.month}-01`, { month: "long" });
  const total = () => dates.reduce((sum, d) => sum + (props.days[d] ?? 0), 0);
  return (
    <button type="button" class="mini" aria-label={`${name()}, ${entries(total())}`} onClick={() => props.onChoose()}>
      <strong>{name()}</strong>
      <span class="mini-days">
        <For each={dates}>
          {(date, i) => <i class={{ now: date === today() }} data-level={Math.min(4, props.days[date] ?? 0) || undefined} style={{ "grid-column-start": i() ? "auto" : String(empty + 1) }} />}
        </For>
      </span>
    </button>
  );
}
