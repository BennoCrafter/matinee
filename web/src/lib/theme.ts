// One colour tints the whole app; styles/base.css derives every shade from it with fixed lightness, so contrast holds.
export const PRESETS = ["#a3243b", "#c2571a", "#a8841c", "#3f7d4e", "#1f7f86", "#2f62b5", "#6b4bb8", "#b0407f"];

export function applyTheme(color: string | null) {
  const root = document.documentElement;
  root.classList.toggle("tinted", !!color);
  root.style.setProperty("--tint", color ?? "");
}
