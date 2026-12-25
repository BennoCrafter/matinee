import { expect, test } from "vitest";
import type { Ai, AiModel, AiPreset } from "../../lib/types";
import { findModels, initials, nameOf, presetOf } from "./providers";

const presets = [
  { name: "ollama", url: "http://localhost:11434", local: true },
  { name: "openai", url: "https://api.openai.com/v1", local: false },
] as AiPreset[];
const model = (name: string, embed = false): AiModel => ({ name, size: null, chat: !embed, embed });

test("a provider is recognised by its address, a local one also on another host", () => {
  expect(presetOf(presets, "http://host.docker.internal:11434")?.name).toBe("ollama");
  expect(presetOf(presets, "https://api.openai.com/v1/")?.name).toBe("openai");
  expect(presetOf(presets, "https://llm.example.com/v1")).toBeUndefined();
  expect(presetOf(presets, "")).toBeUndefined();
  expect(["LM Studio", "OpenRouter", "Mistral"].map(initials)).toEqual(["LM", "OR", "Mi"]);
});

test("fitting models come first, every word has to match", () => {
  const all = [model("qwen-embed", true), model("qwen3:8b"), model("gemma")];
  expect(findModels(all, "chat", "").map((m) => m.name)).toEqual(["qwen3:8b", "gemma", "qwen-embed"]);
  expect(findModels(all, "chat", "8b QWEN").map((m) => m.name)).toEqual(["qwen3:8b"]);
});

test("providers of the same kind are told apart by their host", () => {
  const providers = [{ id: "1", url: "http://nas:11434" }, { id: "2", url: "http://mac:11434" }, { id: "3", url: "https://api.openai.com/v1" }];
  const ai = { presets: presets.map((p) => ({ ...p, label: p.name })), providers } as Ai;
  expect(["1", "2", "3"].map((id) => nameOf(ai, id))).toEqual(["ollama (nas:11434)", "ollama (mac:11434)", "openai"]);
});
