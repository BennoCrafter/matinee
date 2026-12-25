// Settings in sections. A phone shows the list first, a wide screen shows it next to the chosen section.
import { Dynamic } from "@solidjs/web";
import { type Component, createSignal, For, Match, Show, Switch } from "solid-js";
import { known, t } from "../lib/i18n";
import { navigate } from "../lib/router";
import { me, settingsSave } from "../state/session";
import { Icon } from "../ui/Icon";
import { Safe } from "../ui/Safe";
import { About } from "./About";
import { Account } from "./Account";
import { AiSettings } from "./ai/AiSettings";
import { Appearance } from "./Appearance";
import { DiarySettings } from "./DiarySettings";
import { Notifications } from "./Notifications";
import { showPart } from "./Part";
import { People } from "./People";
import { Plugins } from "./Plugins";
import { Streaming } from "./Streaming";

type Label = { label: () => string; admin?: boolean };
/** holds: the settings in it, for the search */
type Part = Label & { id: string; holds?: () => string[] };
type Section = Label & { slug: string; view: Component; parts?: Part[]; holds?: () => string[] };
type Group = { label?: () => string; sections: Section[] };

const GROUPS: Group[] = [
  {
    label: () => t("You"),
    sections: [
      {
        slug: "appearance",
        label: () => t("Appearance"),
        view: Appearance,
        parts: [
          { id: "theme", label: () => t("Theme"), holds: () => [t("Light or dark"), t("Own colour")] },
          { id: "titlepage", label: () => t("Title page"), holds: () => [t("Poster"), t("Wide picture"), t("Compact")] },
          { id: "ratings", label: () => t("Ratings"), holds: () => [t("Half stars"), t("1 to 10")] },
          { id: "language", label: () => t("Language"), holds: () => ["English", "Deutsch"] },
        ],
      },
      {
        slug: "diary",
        label: () => t("Diary"),
        view: DiarySettings,
        parts: [
          { id: "moods", label: () => t("Moods") },
          { id: "privacy", label: () => t("Privacy"), holds: () => [t("Others may read my diary")] },
          { id: "jellyfin", label: () => "Jellyfin" },
          { id: "import", label: () => t("Letterboxd import") },
        ],
      },
      {
        slug: "streaming",
        label: () => t("Streaming"),
        view: Streaming,
        parts: [
          { id: "services", label: () => t("Your streaming services") },
          { id: "order", label: () => t("Where to look first") },
        ],
      },
      {
        slug: "ai",
        label: () => t("AI"),
        view: AiSettings,
        parts: [
          { id: "providers", label: () => t("Providers"), admin: true },
          { id: "models", label: () => t("Models"), admin: true, holds: () => [t("Use AI in matinee"), t("How long an answer may take"), t("Search by meaning")] },
          { id: "suggestions", label: () => t("Suggestions for you"), holds: () => [t("Let a language model choose")] },
          { id: "chat", label: () => t("Chat"), holds: () => [t("Show the chat button"), t("Only what I can watch right now"), t("Also what I have already seen"), t("Titles per answer"), t("Use my diary")] },
          { id: "claude", label: () => t("Claude access") },
        ],
      },
      { slug: "notifications", label: () => t("Notifications"), view: Notifications, holds: () => [t("New episode"), t("New season"), t("Rating missing")] },
      {
        slug: "account",
        label: () => t("Account"),
        view: Account,
        holds: () => [t("Sign out")],
        parts: [
          { id: "profile", label: () => t("Profile picture") },
          { id: "password", label: () => t("Change password") },
        ],
      },
    ],
  },
  {
    label: () => t("Household"),
    sections: [
      { slug: "people", label: () => t("People"), admin: true, view: People, holds: () => [t("Add a person")] },
      {
        slug: "plugins",
        label: () => t("Plugins"),
        admin: true,
        view: Plugins,
        parts: [
          { id: "connections", label: () => t("Connections") },
          { id: "fields", label: () => t("More fields in the diary") },
        ],
      },
    ],
  },
  { sections: [{ slug: "about", label: () => t("About"), view: About }] },
];

const visible = <T extends Label>(all: T[] = []) => all.filter((s) => !s.admin || me().admin);

type Hit = { href: string; label: string; place: string };

/** Everything that contains all the words, the name of a section or part before what is in it. */
function find(groups: Group[], text: string) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const all = groups.flatMap((g) => visible(g.sections)).flatMap((s): Hit[] => {
    const href = `/settings/${s.slug}`;
    return [
      { href, label: s.label(), place: "" },
      ...visible(s.parts).map((p) => ({ href: `${href}/${p.id}`, label: p.label(), place: s.label() })),
      ...(s.holds?.() ?? []).map((label) => ({ href, label, place: s.label() })),
      ...visible(s.parts).flatMap((p) => (p.holds?.() ?? []).map((label) => ({ href: `${href}/${p.id}`, label, place: `${s.label()} · ${p.label()}` }))),
    ];
  });
  const has = (where: string) => words.every((w) => where.toLowerCase().includes(w));
  const named = all.filter((h) => has(h.label));
  return [...named, ...all.filter((h) => !named.includes(h) && has(`${h.place} ${h.label}`))];
}

export function SettingsPage(props: { section: string }) {
  const groups = () => GROUPS.filter((g) => visible(g.sections).length);
  const current = () => groups().flatMap((g) => visible(g.sections)).find((s) => s.slug === props.section) ?? GROUPS[0].sections[0];
  const [query, setQuery] = createSignal("");
  const hits = () => find(groups(), query());
  return (
    <div class={["settings", { chosen: !!props.section }]}>
      <div class="settings-list">
        <h1>{t("Settings")}</h1>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const [first] = hits();
            if (!query().trim() || !first) return;
            setQuery("");
            navigate(first.href);
          }}
        >
          <input
            class="input"
            type="search"
            autocomplete="off"
            placeholder={t("Search settings")}
            aria-label={t("Search settings")}
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          />
        </form>
        <Show when={query().trim()}>
          <Found hits={hits()} onOpen={() => setQuery("")} />
        </Show>
        <nav aria-label={t("Settings")} hidden={!!query().trim()}>
          <For each={groups()}>
            {(group) => (
              <div class="settings-group">
                <Show when={group.label}>{(label) => <h2>{label()()}</h2>}</Show>
                <For each={visible(group.sections)}>
                  {(s) => (
                    <>
                      <a href={`/settings/${s.slug}`} aria-current={s === current() ? "page" : undefined}>
                        <span>
                          {s.label()}
                          <Show when={s.parts}>
                            <small class="muted phone-only">{visible(s.parts).map((p) => p.label()).join(", ")}</small>
                          </Show>
                        </span>
                        <Icon name="next" />
                      </a>
                      <Show when={s === current()}>
                        <Parts section={s} />
                      </Show>
                    </>
                  )}
                </For>
              </div>
            )}
          </For>
        </nav>
      </div>
      <div class="settings-section">
        <a class="round phone-only" href="/settings" aria-label={t("All settings")}>
          <Icon name="back" />
        </a>
        <header class="page-top">
          <h1>{current().label()}</h1>
          <SaveState />
        </header>
        <nav class="phone-only" aria-label={t("On this page")}>
          <Parts section={current()} />
        </nav>
        <Show keyed when={current()}>
          {(section) => (
            <Safe>
              <Dynamic component={section.view} />
            </Safe>
          )}
        </Show>
      </div>
    </div>
  );
}

function Found(props: { hits: Hit[]; onOpen: () => void }) {
  return (
    <div class="settings-found" role="status">
      <Show when={props.hits.length} fallback={<p class="muted">{t("No setting found.")}</p>}>
        <For each={props.hits}>
          {(hit) => (
            <a href={hit.href} onClick={() => props.onOpen()}>
              <span>
                {hit.label}
                <Show when={hit.place}>
                  <small class="muted">{hit.place}</small>
                </Show>
              </span>
              <Icon name="next" />
            </a>
          )}
        </For>
      </Show>
    </div>
  );
}

/** Links to the parts of a section: under its name in the list, on a phone above its content. */
function Parts(props: { section: Section }) {
  return (
    <Show when={props.section.parts}>
      <div class="settings-parts">
        <For each={visible(props.section.parts)}>
          {(part) => (
            <a href={`/settings/${props.section.slug}/${part.id}`} onClick={() => showPart(part.id, true)}>
              {part.label()}
            </a>
          )}
        </For>
      </div>
    </Show>
  );
}

function SaveState() {
  return (
    <span class="save-state muted small" role="status">
      <Switch>
        <Match when={settingsSave.status() === "error"}>
          <button type="button" class="button text danger" onClick={() => settingsSave.flush()}>
            {t("Not saved, try again")}: {known(settingsSave.error())}
          </button>
        </Match>
        <Match when={settingsSave.status() === "saved"}>{t("Saved")}</Match>
      </Switch>
    </span>
  );
}
