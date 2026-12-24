import type { Mood } from "../lib/types";

/** What the server accepts: rows with an emoji, each emoji once. Half-filled rows wait in the editor. */
export function usableMoods(moods: Mood[]): Mood[] {
  const seen = new Set<string>();
  return moods.flatMap(({ emoji, label }) => {
    const clean = emoji.trim();
    if (!clean || seen.has(clean)) return [];
    seen.add(clean);
    return [{ emoji: clean, label: label.trim() }];
  });
}
