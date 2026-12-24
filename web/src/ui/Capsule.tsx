// One small message at a time, for errors and for things that can be undone.
import { createSignal, Show } from "solid-js";
import { known, t } from "../lib/i18n";
import { Icon } from "./Icon";

type Message = { text: string; action?: { label: string; run: () => void } };

const [message, setMessage] = createSignal<Message | null>(null);
let timer: ReturnType<typeof setTimeout>;
let box: HTMLDivElement | undefined;

export function notify(text: string, action?: Message["action"]) {
  setMessage({ text, action });
  clearTimeout(timer);
  timer = setTimeout(dismiss, 7000);
  // showing the popover again lifts it above a dialog that opened in the meantime
  box?.hidePopover();
  box?.showPopover();
}

function dismiss() {
  setMessage(null);
  box?.hidePopover();
}

export function Capsule() {
  return (
    <div ref={(el) => (box = el)} class="capsule" popover="manual" role="status">
      <Show when={message()}>
        {(m) => (
          <>
            <span>{known(m().text)}</span>
            <Show when={m().action}>
              {(action) => (
                <button
                  type="button"
                  class="capsule-action"
                  onClick={() => {
                    const { run } = action();
                    dismiss();
                    run();
                  }}
                >
                  {action().label}
                </button>
              )}
            </Show>
            <button type="button" class="round" aria-label={t("Dismiss")} onClick={dismiss}>
              <Icon name="close" />
            </button>
          </>
        )}
      </Show>
    </div>
  );
}
