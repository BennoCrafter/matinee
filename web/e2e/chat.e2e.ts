import type { Page } from "@playwright/test";
import { expect, sheet, test } from "./app";

const button = (page: Page) => page.getByRole("button", { name: "Ask matinee" });
const panel = (page: Page) => page.getByRole("dialog", { name: "Ask matinee" });
const field = (page: Page) => page.getByLabel("Your question");

/** Lets the test send the answer line by line, which a fulfilled route can't. */
async function byHand(page: Page) {
  await page.addInitScript(() => {
    const real = window.fetch;
    const chat = { asked: [] as unknown[], stopped: 0, say: (_: unknown) => {}, end: () => {} };
    Object.assign(window, { chat });
    window.fetch = async (url, init) => {
      if (url !== "/api/chat") return real(url, init);
      chat.asked.push(JSON.parse(String(init?.body)).messages);
      return new Response(
        new ReadableStream({
          start(stream) {
            chat.say = (line) => stream.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`));
            chat.end = () => stream.close();
            init?.signal?.addEventListener("abort", () => {
              chat.stopped++;
              stream.error(new Error("aborted"));
            });
          },
        }),
      );
    };
  });
  const run = (what: "say" | "end", line?: unknown) => page.evaluate(([w, l]) => (window as any).chat[w as string](l), [what, line] as const);
  return { say: (line: unknown) => run("say", line), end: () => run("end"), get: (key: "asked" | "stopped") => page.evaluate((k) => (window as any).chat[k], key) };
}

test("ask, get titles, open one, go on talking", async ({ page, open, phone }) => {
  await open("/");
  await button(page).click();
  if (!phone) await expect(field(page)).toBeFocused();
  await panel(page).getByRole("button", { name: "Something funny under 100 minutes" }).click();
  await expect(panel(page).getByText("Two that fit, answer 1.")).toBeVisible();
  await expect(panel(page).getByText("light, quick and never mean")).toBeVisible();
  await expect(panel(page).getByRole("link", { name: "Search in magpie" }).first()).toHaveAttribute("rel", "noreferrer");
  const save = panel(page).getByRole("button", { name: "Marzipan Heist on the watchlist" });
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");

  await panel(page).locator(".pick > a").first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Marzipan Heist" })).toBeVisible();
  if (phone) {
    await expect(panel(page)).toBeHidden();
    await button(page).click();
  }
  await expect(panel(page).getByText("Two that fit, answer 1.")).toBeVisible();
  await field(page).fill("something else");
  await field(page).press("Enter");
  await expect(field(page)).toHaveValue("");
  await expect(panel(page).getByText("Two that fit, answer 3.")).toBeVisible(); // it got the whole conversation

  await panel(page).getByRole("button", { name: "Log Marzipan Heist" }).last().click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(panel(page)).toBeVisible();

  await panel(page).getByRole("button", { name: "New chat" }).click();
  await expect(panel(page).getByRole("button", { name: "Something funny under 100 minutes" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(button(page)).toBeFocused();
});

test("status, stop, a broken answer and trying again", async ({ page, open }) => {
  const chat = await byHand(page);
  await open("/watchlist");
  await button(page).click();
  await field(page).fill("first line");
  await field(page).press("Shift+Enter");
  await field(page).pressSequentially("second");
  await expect(field(page)).toHaveValue("first line\nsecond");
  await panel(page).getByRole("button", { name: "Send" }).click();
  await chat.say({ type: "status", text: "Looking up “first”" });
  await expect(panel(page).getByText("Looking up “first”")).toBeVisible();
  await chat.say({ type: "status", text: "Choosing the best ones" });
  await expect(panel(page).getByText("Looking up “first”")).toHaveCount(0);
  await expect(panel(page).getByText("Choosing the best ones")).toBeVisible();
  await panel(page).getByRole("button", { name: "Stop" }).click();
  await expect(panel(page).getByText("Stopped.")).toBeVisible();
  expect(await chat.get("stopped")).toBe(1);

  await field(page).fill("again");
  await field(page).press("Enter");
  await chat.say({ type: "error", error: "The language model is busy" });
  await expect(panel(page).getByText("The language model is busy")).toBeVisible();
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await chat.end();
  await expect(panel(page).getByText("The answer broke off")).toBeVisible();
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await chat.say({ type: "answer", text: "Nothing to show, just talk.", titles: [] });
  await expect(panel(page).getByText("Nothing to show, just talk.")).toBeVisible();
  // the stopped question isn't sent again
  expect(await chat.get("asked")).toEqual([[{ role: "user", text: "first line\nsecond" }], ...Array(3).fill([{ role: "user", text: "again" }])]);
});

test("the button keeps clear of the tabs and the end of the page, and can be switched off", async ({ page, open, phone }) => {
  await open("/title/tv-1");
  await expect(page.getByText("Harbour Master")).toBeAttached();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const box = async (selector: string) => {
    const found = await page.locator(selector).boundingBox();
    if (!found) throw new Error(selector);
    return found;
  };
  const round = await box(".chat-button");
  const credit = await box(".credit");
  expect(credit.y + credit.height).toBeLessThan(round.y);
  if (phone) expect(round.y + round.height).toBeLessThan((await box(".dock")).y);

  await page.goto("/settings/streaming");
  await page.getByRole("switch", { name: "Show the chat button" }).click();
  await expect(button(page)).toHaveCount(0);
});

test("without a language model there is no chat, and the switches say why", async ({ page, open }) => {
  await open("/settings/streaming");
  await page.route("**/api/meta", (route) => route.fulfill({ json: { fields: [], sources: [], providers: [], region: "DE", notifier: false, llm: false } }));
  await page.reload();
  await expect(page.getByRole("switch", { name: "Show the chat button" })).toBeDisabled();
  await expect(page.getByText("There is no language model yet.").first()).toBeVisible();
  await expect(button(page)).toHaveCount(0);
});
