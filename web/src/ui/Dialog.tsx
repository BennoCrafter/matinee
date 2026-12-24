// The native <dialog> does the hard parts: focus stays inside, the page behind is inert.
import type { JSX } from "@solidjs/web";
import { createEffect } from "solid-js";
import { closeOnEscape } from "./escape";

export function Dialog(props: { open: boolean; onClose: () => void; label: string; class: string; children: JSX.Element }) {
  let dialog!: HTMLDialogElement;
  let pressed: EventTarget | null = null;
  closeOnEscape(() => props.open, () => props.onClose());
  createEffect(
    () => props.open,
    (open) => {
      if (open && !dialog.open) dialog.showModal();
      if (!open && dialog.open) dialog.close();
    },
  );
  return (
    <dialog
      ref={dialog}
      class={["dialog", props.class]}
      aria-label={props.label}
      // also fires after we closed it ourselves; only the back gesture is news
      onClose={() => props.open && props.onClose()}
      onPointerDown={(e) => (pressed = e.target)}
      // both on the backdrop: selecting text and letting go outside doesn't close
      onClick={(e) => e.target === dialog && pressed === dialog && props.onClose()}
    >
      <div class="dialog-body">{props.children}</div>
    </dialog>
  );
}
