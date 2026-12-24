// The two buttons that follow a title around: log it, and on the watchlist.
import { createSignal, Show } from "solid-js";
import { t } from "../lib/i18n";
import type { Card } from "../lib/types";
import { setListed } from "../state/actions";
import { Icon, type IconName } from "./Icon";

/** Runs one action at a time, so a double tap doesn't log twice. */
export function createBusy() {
  const [busy, setBusy] = createSignal(false);
  const run = async (action: () => Promise<unknown>) => {
    if (busy()) return;
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** With `on` it shows whether something is seen, without it is an action: only what is seen gets a check mark. */
export function Tick(props: { label: string; on?: boolean; disabled?: boolean; onTap: () => Promise<unknown> }) {
  const { busy, run } = createBusy();
  return (
    <button
      type="button"
      class={["tick", { on: !!props.on, busy: busy() }]}
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.on === undefined ? undefined : props.on ? "true" : "false"}
      disabled={props.disabled}
      onClick={() => run(() => props.onTap())}
    >
      <Show when={props.on !== false}>
        <Icon name={props.on ? "check" : "plus"} />
      </Show>
    </button>
  );
}

/** Whether a title is on a list, shown changed right away and taken back if the server says no. */
function createListed(card: () => Card, shared: boolean) {
  const [on, setOn] = createSignal(() => (shared ? card().shared : card().listed));
  const toggle = async () => {
    const next = !on();
    setOn(next);
    if (!(await setListed(card().id, next, shared))) setOn(!next);
  };
  return { on, toggle };
}

export function SaveTick(props: { card: Card }) {
  const { on, toggle } = createListed(() => props.card, false);
  return (
    <button type="button" class={["tick", { on: on() }]} aria-pressed={on() ? "true" : "false"} aria-label={t("{title} on the watchlist", { title: props.card.title })} title={t("{title} on the watchlist", { title: props.card.title })} onClick={toggle}>
      <Icon name="save" />
    </button>
  );
}

export function ListButton(props: { card: Card; shared: boolean; icon: IconName; label: string }) {
  const { on, toggle } = createListed(() => props.card, props.shared);
  return (
    <button type="button" class={["button", "quiet", "list-button", { on: on() }]} aria-pressed={on() ? "true" : "false"} onClick={toggle}>
      <Icon name={props.icon} />
      {props.label}
    </button>
  );
}
