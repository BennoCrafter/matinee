import { flush, For, Show } from "solid-js";
import { known, t } from "../lib/i18n";
import type { Source } from "../lib/types";
import { changeSettings, settings } from "../state/session";
import { Icon } from "../ui/Icon";

export function SourceOrder(props: { sources: Source[] }) {
  const rows = () => settings().watch;
  const info = (name: string) => props.sources.find((s) => s.source === name);

  const move = (name: string, by: number, button: HTMLElement) => {
    const next = [...rows()];
    const at = next.findIndex((r) => r.source === name);
    if (!next[at + by]) return;
    [next[at], next[at + by]] = [next[at + by], next[at]];
    changeSettings({ watch: next });
    flush();
    button.focus(); // moving a row in the page drops the focus
  };
  const toggle = (name: string, on: boolean) => changeSettings({ watch: rows().map((r) => (r.source === name ? { ...r, on } : r)) });

  return (
    <ol class="card sources">
      <For each={rows()} keyed={(r) => r.source}>
        {(row, i) => {
          const source = () => info(row().source);
          const label = () => known(source()?.label ?? row().source);
          return (
            <li>
              <button type="button" class="round" aria-label={t("Move {name} up", { name: label() })} aria-disabled={i() === 0 ? "true" : "false"} onClick={(e) => move(row().source, -1, e.currentTarget)}>
                <Icon name="up" />
              </button>
              <button
                type="button"
                class="round"
                aria-label={t("Move {name} down", { name: label() })}
                aria-disabled={i() === rows().length - 1 ? "true" : "false"}
                onClick={(e) => move(row().source, 1, e.currentTarget)}
              >
                <Icon name="down" />
              </button>
              <span>
                <strong>{label()}</strong>
                <small class="muted">{known(source()?.description ?? "")}</small>
                <Show when={source()?.ready === false}>
                  <small class="error">{t("Not set up yet. An admin can do that under Plugins.")}</small>
                </Show>
              </span>
              <input type="checkbox" role="switch" aria-label={t("Look in {name}", { name: label() })} checked={row().on} onChange={(e) => toggle(row().source, e.currentTarget.checked)} />
            </li>
          );
        }}
      </For>
    </ol>
  );
}
