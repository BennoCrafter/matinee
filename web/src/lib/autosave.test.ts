import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createAutosave } from "./autosave";

type Patch = { note?: string; rating?: number };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("quick changes go out together, a change during a request goes out after it", async () => {
  const sent: Patch[] = [];
  let finish = () => {};
  const save = createAutosave<Patch>((patch) => {
    sent.push(patch);
    return new Promise<void>((done) => (finish = done));
  });
  save.change({ note: "a" }, 500);
  save.change({ note: "ab", rating: 8 }, 500);
  await vi.advanceTimersByTimeAsync(500);
  expect(sent).toEqual([{ note: "ab", rating: 8 }]);
  save.change({ rating: 9 });
  await vi.advanceTimersByTimeAsync(10);
  expect(sent).toHaveLength(1);
  finish();
  await vi.advanceTimersByTimeAsync(10);
  expect(sent[1]).toEqual({ rating: 9 });
});

test("a failed change is kept and sent again with the newer ones", async () => {
  const send = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(null);
  const save = createAutosave<Patch>(send);
  save.change({ note: "kept", rating: 3 });
  await vi.advanceTimersByTimeAsync(1);
  expect(save.status()).toBe("error");
  save.change({ rating: 4 });
  await save.flush();
  expect(send).toHaveBeenLastCalledWith({ note: "kept", rating: 4 });
});
