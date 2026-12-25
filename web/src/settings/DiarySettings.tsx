import { createSignal, For, Show, untrack } from "solid-js";
import { api } from "../lib/api";
import { known, t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { Mood } from "../lib/types";
import { changeSettings, settings } from "../state/session";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { Switch } from "../ui/Switch";
import { usableMoods } from "./moods";
import { LetterboxdImport } from "./LetterboxdImport";
import { Part } from "./Part";

const MOST = 24;

export function DiarySettings() {
  return (
    <>
      <Moods />
      <Part id="privacy">
        <h2>{t("Privacy")}</h2>
        <Switch
          label={t("Others may read my diary")}
          hint={t("Everyone in this household, with your ratings and notes.")}
          on={settings().public}
          onChange={(on) => changeSettings({ public: on })}
        />
      </Part>
      <Jellyfin />
      <LetterboxdImport />
    </>
  );
}

function Moods() {
  const [moods, setMoods] = createSignal<Mood[]>(untrack(() => settings().moods)); // a draft: it also holds unfinished rows
  const change = (next: Mood[], wait = 0) => {
    setMoods(next);
    const usable = usableMoods(next);
    if (usable.length) changeSettings({ moods: usable }, wait);
  };
  const edit = (at: number, patch: Partial<Mood>) => change(moods().map((m, i) => (i === at ? { ...m, ...patch } : m)), 600);
  const twice = () => moods().some((m, i) => m.emoji.trim() && moods().findIndex((o) => o.emoji.trim() === m.emoji.trim()) < i);

  return (
    <Part id="moods">
      <h2>{t("Moods")}</h2>
      <p class="muted">{t("The moods you can add to an entry.")}</p>
      <ul class="card mood-list">
        <For each={moods()} keyed={false}>
          {(mood, i) => (
            <li>
              <input class="input emoji" aria-label={t("Emoji")} maxlength="16" value={mood().emoji} onInput={(e) => edit(i, { emoji: e.currentTarget.value })} />
              <input class="input" aria-label={t("Name of the mood")} maxlength="30" value={known(mood().label)} onInput={(e) => edit(i, { label: e.currentTarget.value })} />
              <button type="button" class="round" aria-label={t("Remove {name}", { name: known(mood().label) || mood().emoji })} disabled={moods().length === 1} onClick={() => change(moods().filter((_, at) => at !== i))}>
                <Icon name="close" />
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show when={twice()}>
        <p class="error small" role="status">{t("You can use each emoji only once. The second one isn't saved.")}</p>
      </Show>
      <button type="button" class="button quiet" disabled={moods().length >= MOST} onClick={() => setMoods([...moods(), { emoji: "", label: "" }])}>
        <Icon name="plus" />
        {t("Add a mood")}
      </button>
    </Part>
  );
}

function Jellyfin() {
  const accounts = useLoad(createLoad(api.jellyfinAccounts));
  return (
    <Part id="jellyfin">
      <h2>Jellyfin</h2>
      <p class="muted">{t("When you finish something in Jellyfin, it's added to your diary.")}</p>
      <Loaded from={accounts}>
        {(list) => (
          <Show when={list().length} fallback={<p class="muted">{t("There's no Jellyfin account to pick. An admin can set up Jellyfin under Plugins.")}</p>}>
            <label class="labelled">
              {t("Your Jellyfin account")}
              <select class="input" onChange={(e) => changeSettings({ jellyfin: e.currentTarget.value || null })}>
                <option value="" selected={!settings().jellyfin}>
                  {t("None")}
                </option>
                <For each={list()}>
                  {(account) => (
                    <option value={account.id} selected={settings().jellyfin === account.id}>
                      {account.name}
                    </option>
                  )}
                </For>
              </select>
            </label>
          </Show>
        )}
      </Loaded>
    </Part>
  );
}
