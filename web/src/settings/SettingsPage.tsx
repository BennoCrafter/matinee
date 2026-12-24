// Settings in sections. A phone shows the list first, a wide screen shows it next to the chosen section.
import { Dynamic } from "@solidjs/web";
import { type Component, For, Match, Show, Switch } from "solid-js";
import { known, t } from "../lib/i18n";
import { me, settingsSave } from "../state/session";
import { Icon } from "../ui/Icon";
import { Safe } from "../ui/Safe";
import { About } from "./About";
import { Account } from "./Account";
import { Appearance } from "./Appearance";
import { ChatSettings } from "./ChatSettings";
import { DiarySettings } from "./DiarySettings";
import { LetterboxdImport } from "./LetterboxdImport";
import { Notifications } from "./Notifications";
import { People } from "./People";
import { Plugins } from "./Plugins";
import { Streaming } from "./Streaming";
import { Tokens } from "./Tokens";

type Section = { slug: string; label: () => string; admin?: boolean; view: Component };

const SECTIONS: Section[] = [
  { slug: "appearance", label: () => t("Appearance"), view: Appearance },
  { slug: "streaming", label: () => t("Streaming and suggestions"), view: Streaming },
  { slug: "chat", label: () => t("Chat"), view: ChatSettings },
  { slug: "diary", label: () => t("Diary and moods"), view: DiarySettings },
  { slug: "notifications", label: () => t("Notifications"), view: Notifications },
  { slug: "import", label: () => t("Letterboxd import"), view: LetterboxdImport },
  { slug: "claude", label: () => t("Claude access"), view: Tokens },
  { slug: "account", label: () => t("Account"), view: Account },
  { slug: "people", label: () => t("People"), admin: true, view: People },
  { slug: "plugins", label: () => t("Plugins"), admin: true, view: Plugins },
  { slug: "about", label: () => t("About"), view: About },
];

export function SettingsPage(props: { section: string }) {
  const sections = () => SECTIONS.filter((s) => !s.admin || me().admin);
  const current = () => sections().find((s) => s.slug === props.section) ?? sections()[0];
  return (
    <div class={["settings", { chosen: !!props.section }]}>
      <div class="settings-list">
        <h1>{t("Settings")}</h1>
        <nav aria-label={t("Settings")}>
          <For each={sections()}>
            {(s) => (
              <a href={`/settings/${s.slug}`} aria-current={s === current() ? "page" : undefined}>
                {s.label()}
                <Icon name="next" />
              </a>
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
