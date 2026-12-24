// Ratings are 1 to 10 everywhere; the person chooses to see half stars or the number.
import { createSignal, For, Show } from "solid-js";
import { t } from "../lib/i18n";
import { settings } from "../state/session";
import { Icon } from "./Icon";

export function ratingText(rating: number) {
  if (settings().scale === "ten") return t("{n} out of 10", { n: rating });
  return t("{n} out of 5 stars", { n: rating / 2 });
}

/** A rating to read. */
export function Rating(props: { value: number }) {
  return (
    <Show when={settings().scale === "stars"} fallback={<span class="rating-ten" role="img" aria-label={ratingText(props.value)}>{props.value}<small>/10</small></span>}>
      <span class="stars" role="img" aria-label={ratingText(props.value)} style={{ "--value": String(props.value) }} />
    </Show>
  );
}

type InputProps = { value: number | null; onRate: (value: number | null) => void; label: string };

/** A rating to change. */
export function RatingInput(props: InputProps) {
  return (
    <div class="rate">
      <Show when={settings().scale === "stars"} fallback={<TenInput {...props} />}>
        <StarInput {...props} />
      </Show>
      <button
        type="button"
        class={["round", "rate-clear", { gone: !props.value }]}
        aria-label={t("Clear rating")}
        aria-hidden={props.value ? undefined : "true"}
        tabindex={props.value ? 0 : -1}
        onClick={() => props.value && props.onRate(null)}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

/** A slider in the shape of stars. The pointer is handled here so that touching the left half of a star gives half. */
function StarInput(props: InputProps) {
  let input!: HTMLInputElement;
  const [dragged, setDragged] = createSignal<number | null>(null);
  const shown = () => dragged() ?? props.value ?? 0;

  const at = (e: PointerEvent & { currentTarget: HTMLElement }) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(10, Math.max(1, Math.ceil(((e.clientX - box.left) / box.width) * 10)));
  };

  return (
    <span
      class={["stars", "stars-input", { lively: dragged() !== null }]}
      style={{ "--value": String(shown()) }}
      onPointerDown={(e) => {
        if (e.button) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        input.focus({ focusVisible: false } as FocusOptions);
        setDragged(at(e));
      }}
      onPointerMove={(e) => dragged() !== null && setDragged(at(e))}
      onPointerUp={(e) => {
        if (dragged() === null) return;
        setDragged(null);
        props.onRate(at(e));
      }}
      onPointerCancel={() => setDragged(null)}
    >
      <input
        ref={input}
        type="range"
        min="0"
        max="10"
        value={String(shown())}
        aria-label={props.label}
        aria-valuetext={shown() ? ratingText(shown()) : t("Not rated")}
        onInput={(e) => props.onRate(Number(e.currentTarget.value) || null)}
      />
    </span>
  );
}

function TenInput(props: InputProps) {
  const name = `rating-${Math.random()}`;
  return (
    <span class="tens" role="radiogroup" aria-label={props.label}>
      <For each={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}>
        {(n) => (
          <label>
            <input type="radio" name={name} checked={props.value === n} onChange={() => props.onRate(n)} />
            <span>{n}</span>
          </label>
        )}
      </For>
    </span>
  );
}
