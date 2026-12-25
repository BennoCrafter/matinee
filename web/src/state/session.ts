// Who is signed in, and their settings. Settings change on screen at once and save themselves.
import { createSignal } from "solid-js";
import { api, whenSignedOut } from "../lib/api";
import { createAutosave } from "../lib/autosave";
import { setLang } from "../lib/i18n";
import { createLoad } from "../lib/load";
import type { Me, Settings } from "../lib/types";

type Session = { ready: boolean; error: string; setup: boolean; version: string; me: Me | null };

const [session, setSession] = createSignal<Session>({ ready: false, error: "", setup: false, version: "", me: null });
export { session };

/** Only used below the login page, where somebody is signed in. */
export const me = () => session().me as Me;
export const settings = () => me().settings;

/** After something about me was saved in another way than changeSettings. */
export const takeMe = (me: Me) => signIn(me);

function signIn(me: Me | null) {
  if (me) setLang(me.settings.lang);
  setSession((s) => ({ ...s, me }));
}

export async function loadSession() {
  try {
    const { version, setup, me } = await api.status();
    setSession({ ready: true, error: "", version, setup, me: null });
    signIn(me);
  } catch (e) {
    setSession((s) => ({ ...s, error: (e as Error).message }));
  }
}

whenSignedOut(() => location.reload()); // a fresh page: the next person finds nothing of this one

export async function signOut() {
  await api.logout();
  location.assign("/"); // a fresh page: nothing of this person stays in memory
}

export const settingsSave = createAutosave<Settings>((patch) => api.saveSettings(patch));

/** wait: milliseconds to collect more changes, for text that is being typed */
export function changeSettings(patch: Partial<Settings>, wait = 0) {
  signIn({ ...me(), settings: { ...settings(), ...patch } });
  settingsSave.change(patch, wait);
}

export const meta = createLoad(api.meta);
