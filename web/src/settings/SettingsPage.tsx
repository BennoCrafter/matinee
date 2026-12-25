// Settings in sections. A phone shows the list first, a wide screen shows it next to the chosen section.
import { Dynamic } from "@solidjs/web";
import { type Component, For, Match, Show, Switch } from "solid-js";
import { known, t } from "../lib/i18n";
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
type Section = Label & { slug: string; view: Component; parts?: (Label & { id: string })[] };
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
          { id: "theme", label: () => t("Theme") },
          { id: "titlepage", label: () => t("Title page") },
          { id: "ratings", label: () => t("Ratings") },
          { id: "language", label: () => t("Language") },
        ],
      },
      {
        slug: "diary",
        label: () => t("Diary"),
        view: DiarySettings,
        parts: [
          { id: "moods", label: () => t("Moods") },
          { id: "privacy", label: () => t("Privacy") },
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
          { id: "models", label: () => t("Models"), admin: true },
          { id: "suggestions", label: () => t("Suggestions for you") },
          { id: "chat", label: () => t("Chat") },
          { id: "claude", label: () => t("Claude access") },
        ],
      },
      { slug: "notifications", label: () => t("Notifications"), view: Notifications },
      { slug: "account", label: () => t("Account"), view: Account },
    ],
  },
  {
    label: () => t("Household"),
    sections: [
      { slug: "people", label: () => t("People"), admin: true, view: People },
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

export function SettingsPage(props: { section: string }) {
  const groups = () => GROUPS.filter((g) => visible(g.sections).length);
  const current = () => groups().flatMap((g) => visible(g.sections)).find((s) => s.slug === props.section) ?? GROUPS[0].sections[0];
  return (
    <div class={["settings", { chosen: !!props.section }]}>
      <div class="settings-list">
        <h1>{t("Settings")}</h1>
        <nav aria-label={t("Settings")}>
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

/** Links to the parts of a section: under its name in the list, on a phone above its content. */
function Parts(props: { section: Section }) {
  return (
    <Show when={props.section.parts}>
      <div class="settings-parts">
        <For each={visible(props.section.parts)}>
          {(part) => (
            <a href={`/settings/${props.section.slug}/${part.id}`} onClick={() => showPart(part.id)}>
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
