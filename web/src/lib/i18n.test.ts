// Every text the app shows exists in German: our own, and the sentences the Python server sends.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { flush } from "solid-js";
import { afterEach, expect, test } from "vitest";
import { de } from "./de";
import { deServer } from "./de-server";
import { known, setLang, t } from "./i18n";

const root = join(import.meta.dirname, "../../..");

function read(folder: string, ending: RegExp) {
  return readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => ending.test(name) && !name.includes(".test."))
    .map((name) => ({ name, text: readFileSync(join(root, folder, name), "utf8") }));
}

const source = read("web/src", /\.tsx?$/).filter((f) => !/i18n|de(-server)?\.ts$/.test(f.name));
const python = read("matinee", /\.py$/).filter((f) => !/(mcp|tools|catalog)\.py$/.test(f.name)); // these talk to a language model

const all = (files: { text: string }[], pattern: RegExp) => files.flatMap((f) => [...f.text.matchAll(pattern)].map((m) => m[1]));
/** f-string holes hold Python code, our keys hold names: only their place matters. */
const shape = (text: string) => text.replace(/\{[^}]*\}/g, "{}");

afterEach(() => {
  setLang("en");
  flush();
});

test("German has every text of the app, and no leftovers", () => {
  const used = new Set(all(source, /\bt\(\s*"((?:[^"\\]|\\.)*)"/g).map((key) => JSON.parse(`"${key}"`)));
  expect(used.size).toBeGreaterThan(150);
  expect([...used].filter((key) => !(key in de))).toEqual([]);
  expect(Object.keys(de).filter((key) => !used.has(key))).toEqual([]);
});

test("t() only gets literal texts, so the test above sees them all", () => {
  expect(all(source, /(\bt\((?!\s*")[^)]*\))/g)).toEqual([]);
});

test("translations keep the holes of their key", () => {
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [key, text] of Object.entries({ ...de, ...deServer })) expect(holes(text), key).toEqual(holes(key));
});

test("German has the sentences of the server", () => {
  const plugins = python.filter((f) => f.name.startsWith("plugins"));
  const sentences = [
    ...all(python, /(?:ValueError|PermissionError|ServiceError|LookupError)\(\s*f?"([^"]+)"/g),
    ...all(python, /(?:\["error"\] = |"error": )"([^"]+)"/g),
    ...all(plugins, /^    (?:label|description) = "([^"]+)"/gm),
    // a description over several lines
    ...all(plugins, /^    description = \(\n((?:\s+"(?:[^"\\]|\\.)*"\n)+)/gm).map((lines) => [...lines.matchAll(/"(?:[^"\\]|\\.)*"/g)].map((m) => JSON.parse(m[0])).join("")),
    ...all(plugins, /Option\("\w+", "([^"]+)"/g),
    ...all(plugins, /Option\("\w+", "[^"]+", "([^"]+)"/g),
    ...all(plugins, /def test\([\s\S]*?\n        return f?"([^"]+)"/g),
  ];
  // lowercase ones are the second half of a sentence about a setting the app never sends wrongly
  const shown = sentences.filter((s) => /^([A-Z{]|\w+ (needs|is already|\{))/.test(s) && shape(s) !== "{} {}" && !/^needs/.test(s));
  expect(shown.length).toBeGreaterThan(40);
  const translated = new Set(Object.keys(deServer).map(shape));
  expect([...new Set(shown.map(shape))].filter((s) => !translated.has(s))).toEqual([]);
});

test("known() fills the holes of a server sentence and leaves unknown text alone", () => {
  setLang("de");
  flush();
  expect(known("jellyfin.local can't be reached")).toBe("jellyfin.local ist nicht erreichbar");
  expect(known("Netflix")).toBe("Netflix");
  expect(t("Up next")).toBe("Als Nächstes");
});
