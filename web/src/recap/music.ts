// The music behind the recap. Muting is remembered on this device.
import { createSignal, onSettled } from "solid-js";
import { api } from "../lib/api";

const KEY = "recap-muted";
let silent = localStorage.getItem(KEY) === "1"; // beside the signal, which changes a moment later
const [muted, setMuted] = createSignal(silent);
export { muted };

/** Plays while the component is there: all tracks in a random order, then again. */
export function createMusic() {
  const audio = new Audio(); // always the same one, or browsers want a tap again for the next track
  audio.volume = 0.6;
  let queue: number[] = [];
  let loading: Promise<void> | null = null;
  let gone = false;

  async function load() {
    if (!queue.length) {
      const { tracks } = await api.recapMusic();
      audio.loop = tracks === 1;
      const order = Array.from({ length: tracks }, (_, n) => ({ n, at: Math.random() }));
      queue = order.sort((a, b) => a.at - b.at).map((x) => x.n);
    }
    // as a whole: Safari only plays an address that answers in parts
    const track = await api.recapTrack(queue.shift() as number);
    URL.revokeObjectURL(audio.src);
    if (!gone) audio.src = URL.createObjectURL(track);
  }

  async function play() {
    if (silent || gone) return;
    try {
      if (!audio.src || audio.ended || audio.error) await (loading ??= load().finally(() => (loading = null)));
      if (!silent && !gone && !document.hidden) await audio.play();
    } catch {
      // no music, or the browser wants a tap first: the next one tries again
    }
  }
  audio.onended = play;
  audio.onerror = () => void (queue.length && play()); // a file it can't read

  onSettled(() => {
    const look = () => (document.hidden ? audio.pause() : play());
    const tap = () => void (audio.paused && play());
    play();
    document.addEventListener("visibilitychange", look);
    document.addEventListener("click", tap);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", look);
      document.removeEventListener("click", tap);
      audio.pause();
      URL.revokeObjectURL(audio.src);
    };
  });

  return () => {
    silent = !silent;
    setMuted(silent);
    localStorage.setItem(KEY, silent ? "1" : "0");
    if (silent) audio.pause();
    else play();
  };
}
