// The look of the app: a complete palette from the server, or one colour that tints everything. For a colour
// styles/base.css derives every shade with fixed lightness, so contrast holds.
import type { Palette, Theme, ThemeChoice } from "./types";

export const PRESETS = ["#a3243b", "#c2571a", "#a8841c", "#3f7d4e", "#1f7f86", "#2f62b5", "#6b4bb8", "#b0407f"];

const KEYS: (keyof Palette)[] = ["bg", "card", "fg", "muted", "line", "control", "accent", "on_accent"];

/** Our variables, each holding the light and the dark colour. */
export const paletteVars = (theme: Theme) =>
  Object.fromEntries(KEYS.map((key) => [`--${key.replace("_", "-")}`, `light-dark(${theme.light[key]}, ${theme.dark[key]})`]));

/** Pale colours are too grey to say "on". */
export function isVivid(color: string) {
  const parts = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
  return Math.max(...parts) - Math.min(...parts) > 60;
}

export const classesOf = ({ color }: Pick<ThemeChoice, "color">) => (color ? ["tinted", ...(isVivid(color) ? ["vivid"] : [])] : []);

export function applyTheme(choice: ThemeChoice, themes: Theme[] | null) {
  if (choice.name && !themes) return; // still loading: the colours of last time are on screen
  const root = document.documentElement;
  const theme = themes?.find((x) => x.name === choice.name);
  root.className = [...(theme ? ["palette"] : classesOf(choice)), choice.mode ?? "auto"].join(" ");
  root.style.cssText = "";
  for (const [name, value] of Object.entries(theme ? paletteVars(theme) : { "--tint": choice.color ?? "" })) root.style.setProperty(name, value);
  localStorage.look = JSON.stringify({ style: root.style.cssText, classes: root.className });
  colourBrowserBar();
}

function colourBrowserBar() {
  const color = getComputedStyle(document.documentElement).backgroundColor;
  for (const tag of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) tag.content = color;
}
globalThis.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", colourBrowserBar);
