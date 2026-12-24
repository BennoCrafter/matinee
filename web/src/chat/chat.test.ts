import { expect, test } from "vitest";
import { lines } from "../lib/api";
import { messagesOf, type Turn } from "./chat";

const turn = (ask: string, more: Partial<Turn> = {}): Turn => ({ ask, steps: [], answer: null, error: "", stopped: false, ...more });

test("the server gets answered questions with their titles, and the new one", () => {
  const card = { id: "movie-1" } as never;
  const turns = [turn("a", { answer: { text: "A", titles: [{ title: card, reason: "r" }], model: "m", seconds: 1 } }), turn("b", { stopped: true }), turn("c")];
  expect(messagesOf(turns)).toEqual([
    { role: "user", text: "a" },
    { role: "assistant", text: "A", titles: ["movie-1"] },
    { role: "user", text: "c" },
  ]);
});

test("lines come out whole, however the network cuts them", async () => {
  const bytes = new TextEncoder().encode('{"text":"ä"}\n\n{"text":"b"}\n{"text":"c"}');
  for (const size of [1, 5, 100]) {
    const parts = Array.from({ length: Math.ceil(bytes.length / size) }, (_, i) => bytes.slice(i * size, (i + 1) * size));
    const got: unknown[] = [];
    for await (const line of lines(new Response(new ReadableStream({ pull: (c) => (parts.length ? c.enqueue(parts.shift()) : c.close()) })))) got.push(line);
    expect(got).toEqual([{ text: "ä" }, { text: "b" }, { text: "c" }]);
  }
});
