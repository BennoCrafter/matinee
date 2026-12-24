import { t } from "../../lib/i18n";
import type { Ai, AiChange, AiModel, AiPreset } from "../../lib/types";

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

/** What leaves the house; empty for a server at home. An unknown address may be either. */
export function privacy(part: "chat" | "embed", preset?: AiPreset) {
  if (preset?.local) return "";
  const name = preset?.label ?? t("this address");
  return part === "chat"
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

/**
 * The search by meaning used the chat's server, and that one changes. null: it can stay as it is. Otherwise it stays
 * on the old server, or goes off when that needs a key, which only the server knows.
 */
export function embedAfter(ai: Ai, url: string, models: AiModel[]): AiChange | null {
  if (!ai.embed.model || ai.embed.url || url === ai.chat.url || models.some((m) => m.name === ai.embed.model)) return null;
  return ai.chat.has_key ? { url: "", model: "" } : { url: ai.chat.url, model: ai.embed.model };
}
