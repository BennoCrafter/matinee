import { Show } from "solid-js";
import { t } from "../lib/i18n";
import { me } from "../state/session";

/** Why everything about the language model is switched off, and the way out. */
export function NoModel() {
  return (
    <p class="notice">
      {t("There is no language model yet.")}{" "}
      <Show when={me().admin} fallback={t("An admin can set one up.")}>
        <a class="inline-link" href="/settings/ai/providers">
          {t("Set one up")}
        </a>
      </Show>
    </p>
  );
}
