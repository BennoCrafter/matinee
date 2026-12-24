// t() takes the English sentence and returns the text in the person's language. i18n.test.ts checks that German has every key.
import { createSignal } from "solid-js";
import { de } from "./de";
import { deServer } from "./de-server";

export type Lang = "en" | "de";

export const [lang, setLang] = createSignal<Lang>(globalThis.navigator?.language?.startsWith("de") ? "de" : "en");

type Values = Record<string, string | number>;

const fill = (text: string, values: Values) => text.replace(/\{(\w+)\}/g, (hole, key) => String(values[key] ?? hole));

export function t(key: string, values: Values = {}) {
  return fill(lang() === "de" ? (de[key] ?? key) : key, values);
}

// "{host} can't be reached" also has to match "jellyfin.local can't be reached"
const patterns = Object.entries(deServer)
  .filter(([key]) => key.includes("{"))
  .map(([key, text]) => {
    const parts = key.split(/\{(\w+)\}/).map((part, i) => (i % 2 ? `(?<${part}>.+)` : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    return [new RegExp(`^${parts.join("")}$`), text] as const;
  });

/** Text the server sends in English: translated when we know the sentence, shown as it is otherwise. */
export function known(text: string) {
  if (lang() !== "de") return text;
  const direct = deServer[text] ?? de[text];
  if (direct) return direct;
  for (const [pattern, translation] of patterns) {
    const found = text.match(pattern);
    if (found) return fill(translation, found.groups ?? {});
  }
  return text;
}
