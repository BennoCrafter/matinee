import { t } from "../../lib/i18n";
import type { Ai, AiJobName, AiModel, AiPreset } from "../../lib/types";

export function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** The provider behind a saved address. Local ones move to another host, but keep their port. */
export function presetOf(presets: AiPreset[], url: string) {
  const host = hostOf(url);
  const port = host.split(":")[1];
  return presets.find((p) => hostOf(p.url) === host || (p.local && port && hostOf(p.url).endsWith(`:${port}`)));
}

/** "Ollama", or "Ollama (nas:11434)" when several look the same. */
export function nameOf(ai: Ai, id: string) {
  const label = (url: string) => presetOf(ai.presets, url)?.label ?? hostOf(url);
  const url = ai.providers.find((p) => p.id === id)?.url ?? "";
  const twice = ai.providers.filter((p) => label(p.url) === label(url)).length > 1;
  return twice ? `${label(url)} (${hostOf(url)})` : label(url);
}

/** What leaves the house; empty for a server at home. An unknown address may be either. */
export function privacy(job: AiJobName, preset?: AiPreset) {
  if (preset?.local) return "";
  const name = preset?.label ?? t("this address");
  if (job === "picks") return t("Everyone's titles, ratings and moods go to {name}, but no notes or names.", { name });
  return job === "chat"
    ? t("Everyone's questions, ratings and moods go to {name}, and so does the diary of everyone who lets the chat read it.", { name })
    : t("Questions and the descriptions of titles go to {name}.", { name });
}

/** "LM Studio" is LM, "OpenRouter" OR, "Mistral" Mi. */
export function initials(label: string) {
  const capitals = label.match(/[A-Z]/g) ?? [];
  return capitals.length > 1 ? capitals.slice(0, 2).join("") : label.slice(0, 2);
}

/** Fitting models first, then those that are for something else. */
export function findModels(models: AiModel[], part: "chat" | "embed", query: string) {
  const words = query.toLowerCase().split(/\s+/);
  const found = models.filter((m) => words.every((w) => m.name.toLowerCase().includes(w)));
  return [...found.filter((m) => m[part]), ...found.filter((m) => !m[part])];
}
