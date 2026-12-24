// ask() shows a question and resolves with the chosen value, or null when it was cancelled.
import { createSignal, For, Show } from "solid-js";
import { t } from "../lib/i18n";
import { Dialog } from "./Dialog";

type Action = { label: string; value: string; danger?: boolean };
type Question = { title: string; text?: string; actions: Action[] };

const [question, setQuestion] = createSignal<Question | null>(null);
const [open, setOpen] = createSignal(false);
let resolve: (value: string | null) => void = () => {};

export function ask(q: Question) {
  setQuestion(q);
  setOpen(true);
  return new Promise<string | null>((done) => (resolve = done));
}

function answer(value: string | null) {
  setOpen(false);
  resolve(value);
  resolve = () => {};
}

export function AskHost() {
  return (
    <Dialog open={open()} onClose={() => answer(null)} label={question()?.title ?? ""} class="ask">
      <h2>{question()?.title}</h2>
      <Show when={question()?.text}>{(text) => <p class="muted">{text()}</p>}</Show>
      <div class="ask-actions">
        <For each={question()?.actions} keyed={(a) => a.value}>
          {(action) => (
            <button type="button" class={["button", { danger: !!action().danger }]} onClick={() => answer(action().value)}>
              {action().label}
            </button>
          )}
        </For>
        <button type="button" class="button quiet" onClick={() => answer(null)}>
          {t("Cancel")}
        </button>
      </div>
    </Dialog>
  );
}
