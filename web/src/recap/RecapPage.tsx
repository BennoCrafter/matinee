// A year as a full-screen story: tap to go on, every screen can be shared as the picture it is.
import { createEffect, createMemo, createSignal, For, onSettled, Show, snapshot, untrack } from "solid-js";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import { back } from "../lib/router";
import type { Recap } from "../lib/types";
import { settings } from "../state/session";
import { notify } from "../ui/Capsule";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { imageUrl } from "../ui/Poster";
import { COLORS, draw, HEIGHT, type Images, WIDTH } from "./draw";
import { createMusic, muted } from "./music";
import { type Slide, slidesOf, spoken } from "./slides";

const LENGTH = 1100; // milliseconds until a screen is complete
const close = () => back("/diary");

export function RecapPage(props: { year: number }) {
  const load = useLoad(createLoad(() => api.recap(untrack(() => props.year))));
  return (
    <Dialog open onClose={close} class="recap" label={t("Your {year}", { year: props.year })}>
      <Loaded
        from={load}
        waiting={
          <div class="recap-wait">
            <p>{t("Adding up your year…")}</p>
          </div>
        }
      >
        {(recap) => <Story recap={recap()} />}
      </Loaded>
      <Show when={!load.data}>
        <button type="button" class="round recap-close" aria-label={t("Close")} onClick={close}>
          <Icon name="close" />
        </button>
      </Show>
    </Dialog>
  );
}

function Story(props: { recap: Recap }) {
  let canvas!: HTMLCanvasElement;
  const slides = untrack(() => slidesOf(snapshot(props.recap), settings().scale, snapshot(settings().moods)));
  const [at, setAt] = createSignal(0);
  const slide = createMemo(() => slides[at()]);
  const images = usePictures(slides);
  const toggleMusic = createMusic();
  const go = (by: number) => setAt(Math.min(slides.length - 1, Math.max(0, at() + by)));

  let frame = 0;
  let started = 0;
  const paint = () => {
    cancelAnimationFrame(frame);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const time = still ? 1 : Math.min(1, (performance.now() - started) / LENGTH);
    draw(canvas, untrack(slide), images.all, time);
    if (time < 1) frame = requestAnimationFrame(paint);
  };
  createEffect(slide, () => {
    started = performance.now();
    paint();
    return () => cancelAnimationFrame(frame);
  });
  createEffect(images.loaded, () => paint());

  onSettled(() => {
    const key = (e: KeyboardEvent) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (by) go(by);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  async function share() {
    const { id } = slide();
    const picture = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
    draw(picture, slide(), images.all);
    const blob = await new Promise<Blob | null>((done) => picture.toBlob(done, "image/png"));
    if (!blob) return notify(t("This picture couldn't be made"));
    const file = new File([blob], `matinee-${props.recap.year}-${id}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file] });
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    // without HTTPS there is no share sheet
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <div class="story" style={{ background: COLORS[slide().color][0], color: COLORS[slide().color][1] }}>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" />
      <p class="sr-only" aria-live="polite">
        {spoken(slide())}
      </p>
      <button type="button" class="story-back" aria-label={t("Previous screen")} disabled={at() === 0} onClick={() => go(-1)} />
      <button type="button" class="story-next" autofocus aria-label={at() === slides.length - 1 ? t("Close") : t("Next screen")} onClick={() => (at() === slides.length - 1 ? close() : go(1))} />
      <div class="story-top">
        <div class="story-progress" aria-hidden="true">
          <For each={slides}>{(_, i) => <i class={{ on: i() <= at() }} />}</For>
        </div>
        <button type="button" class="round" aria-label={t("Music")} aria-pressed={muted() ? "false" : "true"} onClick={toggleMusic}>
          <Icon name={muted() ? "muted" : "sound"} />
        </button>
        <button type="button" class="round" aria-label={t("Share this screen as a picture")} onClick={share}>
          <Icon name="share" />
        </button>
        <button type="button" class="round" aria-label={t("Close")} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}

function usePictures(slides: Slide[]) {
  const all: Images = new Map();
  const [loaded, setLoaded] = createSignal(0);
  onSettled(() => {
    document.fonts.load('800 40px "Nunito Variable"').then(() => setLoaded((n) => n + 1));
    for (const path of new Set(slides.flatMap((s) => s.blocks.flatMap((b) => (b.type === "posters" || b.type === "faces" ? b.items.flatMap((i) => i.path ?? []) : []))))) {
      const image = new Image();
      image.onload = () => {
        all.set(path, image);
        setLoaded((n) => n + 1);
      };
      image.src = imageUrl("w500", path);
    }
  });
  return { all, loaded };
}
