// The three states of a list or page: waiting, failed, there.
import type { JSX } from "@solidjs/web";
import { Match, Switch } from "solid-js";
import { t } from "../lib/i18n";
import type { Load } from "../lib/load";
import { Failed } from "./Failed";
import { Safe } from "./Safe";

export function Loaded<T>(props: { from: Load<T>; waiting?: JSX.Element; children: (data: () => NonNullable<T>) => JSX.Element }) {
  return (
    <Switch>
      <Match when={props.from.data}>{(data) => <Safe>{props.children(data as () => NonNullable<T>)}</Safe>}</Match>
      <Match when={props.from.error}>
        {(error) => <Failed error={error()} retry={() => props.from.reload()} />}
      </Match>
      <Match when={true}>{props.waiting ?? <p class="muted">{t("Loading…")}</p>}</Match>
    </Switch>
  );
}
