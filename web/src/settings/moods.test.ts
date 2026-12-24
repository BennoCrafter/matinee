import { expect, test } from "vitest";
import { usableMoods } from "./moods";

test("half-filled and repeated moods aren't sent", () => {
  expect(
    usableMoods([
      { emoji: " 😂 ", label: "Funny " },
      { emoji: "", label: "Nothing" },
      { emoji: "😂", label: "Again" },
      { emoji: "🥰", label: "" },
    ]),
  ).toEqual([
    { emoji: "😂", label: "Funny" },
    { emoji: "🥰", label: "" },
  ]);
});
