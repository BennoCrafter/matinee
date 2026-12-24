import { expect, test } from "vitest";
import type { Ai, AiModel, AiPreset } from "../../lib/types";
import { embedAfter, findModels, initials, presetOf } from "./providers";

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

test("the search by meaning survives a change of the chat's server where it can", () => {
  const ai = (has_key: boolean, embedUrl = "") => ({ chat: { url: "http://old", has_key, model: "m" }, embed: { url: embedUrl, has_key: false, model: "e" } }) as Ai;
  expect(embedAfter(ai(false), "http://old", [])).toBeNull();
  expect(embedAfter(ai(false), "http://new", [model("e", true)])).toBeNull();
  expect(embedAfter(ai(false, "http://own"), "http://new", [])).toBeNull();
  expect(embedAfter(ai(false), "http://new", [])).toEqual({ url: "http://old", model: "e" });
  expect(embedAfter(ai(true), "http://new", [])).toEqual({ url: "", model: "" });
});
