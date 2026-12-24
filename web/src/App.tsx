import { createEffect, Match, Show, Switch } from "solid-js";
import { DetailPage } from "./detail/DetailPage";
import { DiaryPage } from "./diary/DiaryPage";
import { lang, t } from "./lib/i18n";
import { path, titleId } from "./lib/router";
import { applyTheme } from "./lib/theme";
import { SettingsPage } from "./settings/SettingsPage";
import { Shell } from "./shell/Shell";
import { SignIn } from "./shell/SignIn";
import { StartPage } from "./start/StartPage";
import { loadSession, session } from "./state/session";
import { Capsule } from "./ui/Capsule";
import { Failed } from "./ui/Loaded";
import { WatchlistPage } from "./watchlist/WatchlistPage";

export function App() {
  createEffect(lang, (l) => void (document.documentElement.lang = l));
  createEffect(() => session().me?.settings.theme.color ?? null, applyTheme);
  return (
    <>
      <Show
        when={session().ready}
        fallback={
          <Show when={session().error}>
            {(error) => (
              <main class="sign-in">
                <Failed error={error()} retry={loadSession} />
              </main>
            )}
          </Show>
        }
      >
        <Show when={session().me} fallback={<SignIn setup={session().setup} />}>
          <Shell>
            <Pages />
          </Shell>
        </Show>
      </Show>
      <Capsule />
    </>
  );
}

function Pages() {
  const section = () => path().match(/^\/settings(?:\/([a-z]*))?$/);
  return (
    <Switch fallback={<NotFound />}>
      <Match when={path() === "/"}>
        <StartPage />
      </Match>
      <Match when={path() === "/watchlist"}>
        <WatchlistPage />
      </Match>
      <Match when={path() === "/diary"}>
        <DiaryPage />
      </Match>
      <Match keyed when={titleId(path())}>
        {(id) => <DetailPage id={id} />}
      </Match>
      <Match when={section()}>{(m) => <SettingsPage section={m()[1] ?? ""} />}</Match>
    </Switch>
  );
}

function NotFound() {
  return (
    <>
      <h1>{t("There is nothing here")}</h1>
      <p>
        <a class="button quiet" href="/">
          {t("Go to Start")}
        </a>
      </p>
    </>
  );
}
