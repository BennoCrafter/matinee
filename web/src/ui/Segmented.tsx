import { For } from "solid-js";

export function Segmented<T extends string>(props: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  const name = `segmented-${Math.random()}`;
  return (
    <div class="segmented" role="radiogroup" aria-label={props.label}>
      <For each={props.options} keyed={(o) => o.value}>
        {(option) => (
          <label>
            <input type="radio" name={name} checked={option().value === props.value} onChange={() => props.onChange(option().value)} />
            <span>{option().label}</span>
          </label>
        )}
      </For>
    </div>
  );
}
