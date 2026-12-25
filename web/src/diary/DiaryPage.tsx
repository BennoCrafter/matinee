import { createSignal, For, Match, onSettled, Show, Switch, untrack } from "solid-js";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { createLoad, type Load, useLoad } from "../lib/load";
import type { DiaryPage as Page } from "../lib/types";
import { me, meta } from "../state/session";
import { notify } from "../ui/Capsule";
import { Chip } from "../ui/Chip";
import { Loaded } from "../ui/Loaded";
import { Segmented } from "../ui/Segmented";
import { MonthView, setMonth } from "./MonthView";
import { Timeline } from "./Timeline";
import { YearView } from "./YearView";

const users = createLoad(api.users);
// kept while you look at a title and come back
const [view, setView] = createSignal<"timeline" | "month" | "year">("timeline");
const [reader, setReader] = createSignal<number | undefined>(undefined);

export function DiaryPage() {
  useLoad(users);
  useLoad(meta); // names of the custom fields
  const others = () => users.data?.filter((u) => u.public && u.id !== me().id) ?? [];
  return (
    <>
      <header class="page-top">
        <h1>{t("Diary")}</h1>
        <Segmented
          label={t("View")}
          value={view()}
          onChange={setView}
          options={[
            { value: "timeline", label: t("Timeline") },
            { value: "month", label: t("Calendar") },
            { value: "year", label: t("Year") },
          ]}
        />
      </header>
      <Show when={others().length}>
        <div class="chips" role="group" aria-label={t("Whose diary")}>
          <Chip on={reader() === undefined} onTap={() => setReader(undefined)} label={t("Mine")} />
          <For each={others()}>{(user) => <Chip on={reader() === user.id} onTap={() => setReader(user.id)} label={user.name} />}</For>
        </div>
      </Show>
      <Show keyed when={`${view()} ${reader() ?? ""}`}>
        {(_) => (
          <div class="swap">
            <Pages view={view()} user={reader()} />
          </div>
        )}
      </Show>
    </>
  );
}

function Pages(props: { view: string; user?: number }) {
  const openMonth = (month: string) => {
    setMonth(month);
    setView("month");
    window.scrollTo(0, 0);
  };
  return (
    <Switch fallback={<Endless user={props.user} />}>
      <Match when={props.view === "month"}>
        <MonthView user={props.user} />
      </Match>
      <Match when={props.view === "year"}>
        <YearView user={props.user} onMonth={openMonth} />
      </Match>
    </Switch>
  );
}

// one per person, kept so that coming back from a title lands at the same place
const diaries = new Map<number | undefined, Load<Page>>();

function diaryOf(user: number | undefined) {
  const kept = diaries.get(user);
  if (kept) return kept;
  // a reload brings back as many entries as were on screen, so the list doesn't shrink under the reader
  const load: Load<Page> = createLoad(async () => {
    const wanted = load.data?.entries.length ?? 0;
    let page = await api.diary({ user });
    while (page.next && page.entries.length < wanted) {
      const more = await api.diary({ user, before: page.next });
      page = { entries: [...page.entries, ...more.entries], next: more.next };
    }
    return page;
  });
  diaries.set(user, load);
  return load;
}

/** The newest entries, and older ones as you scroll. */
function Endless(props: { user?: number }) {
  const load = useLoad(diaryOf(untrack(() => props.user))); // the parent makes a new one for another person
  const [busy, setBusy] = createSignal(false);

  async function more() {
    const before = load.data?.next;
    if (!before || busy()) return;
    setBusy(true);
    try {
      const page = await api.diary({ user: props.user, before });
      if (load.data?.next === before)
        load.change((d) => {
          d.entries.push(...page.entries);
          d.next = page.next;
        });
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function More() {
    let button!: HTMLButtonElement;
    onSettled(() => {
      const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && more(), { rootMargin: "600px" });
      watcher.observe(button);
      return () => watcher.disconnect();
    });
    return (
      <button ref={button} type="button" class="button quiet" onClick={more}>
        {busy() ? t("Loading…") : t("Show older entries")}
      </button>
    );
  }

  return (
    <div class="reading">
      <Loaded from={load} waiting={<div class="skeleton rows" />}>
        {(data) => (
          <Show
            when={data().entries.length}
            fallback={<p class="muted">{props.user === undefined ? t("Your diary is still empty. Search for something you've watched.") : t("Nothing logged yet.")}</p>}
          >
            <Timeline entries={data().entries} readOnly={props.user !== undefined} />
            <Show keyed when={data().next}>
              {(_) => <More />}
            </Show>
          </Show>
        )}
      </Loaded>
    </div>
  );
}
