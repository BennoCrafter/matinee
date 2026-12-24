import { Show } from "solid-js";
import { t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import type { Notify } from "../lib/types";
import { changeSettings, meta, settings } from "../state/session";
import { Loaded } from "../ui/Loaded";
import { Switch } from "../ui/Switch";

export function Notifications() {
  useLoad(meta);
  const set = (patch: Partial<Notify>) => changeSettings({ notify: { ...settings().notify, ...patch } });
  return (
    <Loaded from={meta}>
      {(data) => (
        <section>
          <Show when={!data().notifier}>
            <p class="muted">{t("matinee can't send notifications yet. An admin can set that up under Plugins.")}</p>
          </Show>
          <Switch label={t("New episode")} hint={t("When a show you follow has one today")} disabled={!data().notifier} on={settings().notify.episode} onChange={(episode) => set({ episode })} />
          <Switch label={t("New season")} hint={t("When one is announced for a show you follow")} disabled={!data().notifier} on={settings().notify.season} onChange={(season) => set({ season })} />
          <Switch label={t("Rating missing")} hint={t("When Jellyfin logged something you haven't rated")} disabled={!data().notifier} on={settings().notify.rating} onChange={(rating) => set({ rating })} />
        </section>
      )}
    </Loaded>
  );
}
