import { createEffect, Match, Show, snapshot, Switch } from "solid-js";
import { DetailPage } from "./detail/DetailPage";
import { DiaryPage } from "./diary/DiaryPage";
import { lang, t } from "./lib/i18n";
import { path, titleId } from "./lib/router";
import { applyTheme } from "./lib/theme";
import { ListPage } from "./lists/ListPage";
import { ListsPage } from "./lists/ListsPage";
import { RecapPage } from "./recap/RecapPage";
import { SettingsPage } from "./settings/SettingsPage";
import { Shell } from "./shell/Shell";
import { SignIn } from "./shell/SignIn";
import { StartPage } from "./start/StartPage";
import { loadSession, meta, session } from "./state/session";
import { Capsule } from "./ui/Capsule";
import { Failed } from "./ui/Failed";
import { Safe } from "./ui/Safe";

export function App() {
  createEffect(lang, (l) => void (document.documentElement.lang = l));
  createEffect(
    () => ({ choice: session().me?.settings.theme, themes: meta.data && (snapshot(meta.data).themes ?? []) }),
    ({ choice, themes }) => choice && applyTheme(choice, themes), // the login page keeps the colours of last time
  );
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
  const year = () => path().match(/^\/recap\/(\d{4})$/)?.[1];
  const list = () => path().match(/^\/lists\/(\d+)$/)?.[1];
  const section = () => path().match(/^\/settings(?:\/([a-z]*)(?:\/[a-z]+)?)?$/);
  return (
    <Switch fallback={<NotFound />}>
      <Match when={path() === "/"}>
        <Safe>
          <StartPage />
        </Safe>
      </Match>
      <Match when={path() === "/lists"}>
        <Safe>
          <ListsPage />
        </Safe>
      </Match>
      <Match keyed when={list()}>
        {(id) => (
          <Safe>
            <ListPage id={Number(id)} />
          </Safe>
        )}
      </Match>
      <Match when={path() === "/diary"}>
        <Safe>
          <DiaryPage />
        </Safe>
      </Match>
      <Match keyed when={year()}>
        {(y) => (
          <Safe>
            <RecapPage year={Number(y)} />
          </Safe>
        )}
      </Match>
      <Match keyed when={titleId(path())}>
        {(id) => (
          <Safe>
            <DetailPage id={id} />
          </Safe>
        )}
      </Match>
      <Match when={section()}>{(m) => <SettingsPage section={m()[1] ?? ""} />}</Match>
    </Switch>
  );
}

function NotFound() {
  return (
    <>
      <h1>{t("There's nothing here")}</h1>
      <p>
        <a class="button quiet" href="/">
          {t("Go to Start")}
        </a>
      </p>
    </>
  );
}
