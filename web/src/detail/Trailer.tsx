// The trailer in a dark player. YouTube hears nothing before the button is pressed.
import { createSignal, Show } from "solid-js";
import { t } from "../lib/i18n";
import type { Title } from "../lib/types";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";

export function Trailer(props: { trailer: NonNullable<Title["trailer"]> }) {
  const [open, setOpen] = createSignal(false);
  const id = () => encodeURIComponent(props.trailer.youtube);
  return (
    <>
      <button
        type="button"
        class="button quiet"
        onClick={(e) => {
          e.currentTarget.focus(); // Safari doesn't on a click, and closing the dialog brings the focus back here
          setOpen(true);
        }}
      >
        <Icon name="play" />
        {t("Trailer")}
      </button>
      <Dialog open={open()} onClose={() => setOpen(false)} label={props.trailer.name} class="trailer">
        <header>
          <strong lang={props.trailer.lang}>{props.trailer.name}</strong>
          {/* always in sight: with the focus in the video, Escape goes to YouTube */}
          <button type="button" class="round" aria-label={t("Close")} onClick={() => setOpen(false)}>
            <Icon name="close" />
          </button>
        </header>
        <div class="trailer-video">
          <Show when={open()}>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${id()}?autoplay=1&playsinline=1&rel=0`}
              title={props.trailer.name}
              referrerpolicy="strict-origin-when-cross-origin" // without a referrer YouTube answers with error 153
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            />
          </Show>
        </div>
        <a class="inline-link small" href={`https://www.youtube.com/watch?v=${id()}`} target="_blank" rel="noreferrer">
          {t("Open on YouTube")}
        </a>
      </Dialog>
    </>
  );
}
