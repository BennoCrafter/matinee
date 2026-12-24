import { expect, test } from "vitest";
import { classesOf, paletteVars, PRESETS } from "./theme";

test("pale colours don't colour the switches, the presets do", () => {
  expect(PRESETS.every((color) => classesOf({ color }).includes("vivid"))).toBe(true);
  for (const color of ["#ffffff", "#ffe9ec", "#222222"]) expect(classesOf({ color })).toEqual(["tinted"]);
  expect(classesOf({ color: null })).toEqual([]);
});

test("a palette fills our variables", () => {
  const colors = { bg: "#1", card: "#2", fg: "#3", muted: "#4", line: "#5", control: "#6", accent: "#7", on_accent: "#8" };
  expect(paletteVars({ name: "x", label: "X", light: colors, dark: { ...colors, on_accent: "#9" } })["--on-accent"]).toBe("light-dark(#8, #9)");
});
