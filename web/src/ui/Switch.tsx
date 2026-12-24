import { Show } from "solid-js";

export function Switch(props: { on: boolean; onChange: (on: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label class="switch">
      <span>
        {props.label}
        <Show when={props.hint}>
          <small class="muted">{props.hint}</small>
        </Show>
      </span>
      <input type="checkbox" role="switch" checked={props.on} disabled={props.disabled} onChange={(e) => props.onChange(e.currentTarget.checked)} />
    </label>
  );
}
