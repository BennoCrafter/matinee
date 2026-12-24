import type { Card } from "../lib/types";

/** Titles already seen in a list: the detail page starts with them while the rest loads. */
export const previews = new Map<string, Card>();
