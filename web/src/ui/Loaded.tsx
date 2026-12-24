// The three states of a list or page: waiting, failed, there.
import type { JSX } from "@solidjs/web";
import { Match, Switch } from "solid-js";
import { known, t } from "../lib/i18n";
import type { Load } from "../lib/load";

export function Loaded<T>(props: { from: Load<T>; waiting?: JSX.Element; children: (data: () => NonNullable<T>) => JSX.Element }) {
  return (
    <Switch>
      <Match when={props.from.data}>{(data) => props.children(data as () => NonNullable<T>)}</Match>
      <Match when={props.from.error}>
        {(error) => <Failed error={error()} retry={() => props.from.reload()} />}
      </Match>
      <Match when={true}>{props.waiting ?? <p class="muted">{t("Loading…")}</p>}</Match>
    </Switch>
  );
}

export function Failed(props: { error: string; retry: () => void }) {
  return (
    <div class="failed" role="alert">
      <p>{known(props.error)}</p>
      <button type="button" class="button quiet" onClick={() => props.retry()}>
        {t("Try again")}
      </button>
    </div>
  );
}
