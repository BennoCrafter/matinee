// The music behind the recap. Muting is remembered on this device.
import { createSignal, onSettled } from "solid-js";
import { api } from "../lib/api";

const KEY = "recap-muted";
let silent = localStorage.getItem(KEY) === "1"; // beside the signal, which changes a moment later
const [muted, setMuted] = createSignal(silent);
export { muted };

/** Plays while the component is there. */
export function createMusic() {
  let audio: HTMLAudioElement | null = null;
  let gone = false;

  async function play() {
    if (silent || gone) return;
    try {
      if (!audio) {
        // as a whole: Safari only plays an address that answers in parts
        const url = URL.createObjectURL(await api.recapMusic());
        audio = new Audio(url);
        audio.loop = true;
        audio.volume = 0.6;
      }
      if (!silent && !gone && !document.hidden) await audio.play();
    } catch {
      // no music, or the browser wants a tap first: the next one tries again
    }
  }

  onSettled(() => {
    const look = () => (document.hidden ? audio?.pause() : play());
    const tap = () => void (audio?.paused && play());
    play();
    document.addEventListener("visibilitychange", look);
    document.addEventListener("click", tap);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", look);
      document.removeEventListener("click", tap);
      audio?.pause();
      if (audio) URL.revokeObjectURL(audio.src);
    };
  });

  return () => {
    silent = !silent;
    setMuted(silent);
    localStorage.setItem(KEY, silent ? "1" : "0");
    if (silent) audio?.pause();
    else play();
  };
}
