import type { Page } from "@playwright/test";
import { expect, sheet, test } from "./app";

const button = (page: Page) => page.getByRole("button", { name: "Ask matinee" });
const panel = (page: Page) => page.getByRole("dialog", { name: "Ask matinee" });
const field = (page: Page) => page.getByLabel("Your question");

const step = (id: number, text: string, state: string, more = {}) => ({ type: "step", id, tool: "x", text, state, detail: "", found: null, titles: [], seconds: 0, ...more });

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

test("steps, stop, a broken answer and trying again", async ({ page, open }) => {
  const chat = await byHand(page);
  await open("/watchlist");
  await button(page).click();
  await field(page).fill("first line");
  await field(page).press("Shift+Enter");
  await field(page).pressSequentially("second");
  await expect(field(page)).toHaveValue("first line\nsecond");
  await panel(page).getByRole("button", { name: "Send" }).click();
  await chat.say(step(1, "Looking up “first”", "running"));
  const steps = panel(page).locator(".steps > li");
  await expect(steps).toHaveCount(1);
  await expect(steps.locator(".spinner")).toBeVisible();
  await chat.say(step(1, "Looking up “first”", "done", { detail: "Mood: tearjerker", found: 12, seconds: 3.2, titles: [{ id: "movie-10", title: "A Quiet Harbour", year: 2022, poster: "/movie-10.svg" }] }));
  await expect(steps).toHaveCount(1); // the same step, now finished
  await expect(steps).toContainText("Mood: tearjerker");
  await expect(steps).toContainText("12 found · 3 s");
  await expect(steps.locator(".spinner")).toHaveCount(0);
  await expect(steps.getByRole("link", { name: "Open A Quiet Harbour" })).toBeVisible();
  await chat.say(step(2, "Choosing the best ones", "running"));
  await expect(steps).toHaveCount(2);
  await panel(page).getByRole("button", { name: "Stop" }).click();
  await expect(panel(page).getByText("Stopped.")).toBeVisible();
  expect(await chat.get("stopped")).toBe(1);
  await expect(panel(page).getByText("Looking up “first”")).toBeHidden(); // folded away
  await expect(panel(page).locator(".spinner")).toHaveCount(0);

  await field(page).fill("again");
  await field(page).press("Enter");
  await chat.say({ type: "error", error: "The language model is busy" });
  await expect(panel(page).getByText("The language model is busy")).toBeVisible();
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await chat.end();
  await expect(panel(page).getByText("The answer broke off")).toBeVisible();
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await chat.say({ type: "answer", text: "Nothing to show, just talk.", titles: [], model: "m", seconds: 2 });
  await expect(panel(page).getByText("Nothing to show, just talk.")).toBeVisible();
  // the stopped question isn't sent again
  expect(await chat.get("asked")).toEqual([[{ role: "user", text: "first line\nsecond" }], ...Array(3).fill([{ role: "user", text: "again" }])]);
});

test("Cmd+J opens and closes it from anywhere, also from a text field", async ({ page, open, phone }) => {
  test.skip(phone, "no keyboard");
  await open("/");
  await expect(button(page)).toHaveAttribute("title", /J\)$/);
  await page.locator("#search-start").click();
  await page.keyboard.press("ControlOrMeta+j");
  await expect(field(page)).toBeFocused();
  await page.keyboard.type("hello");
  await expect(field(page)).toHaveValue("hello");
  await page.keyboard.press("ControlOrMeta+j");
  await expect(panel(page)).toBeHidden();
  await page.getByRole("button", { name: "Log The Lighthouse Shift S2 E2" }).click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+j"); // not behind a sheet
  await expect(panel(page)).toBeHidden();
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

  await button(page).click();
  await panel(page).getByRole("link", { name: "Chat settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Chat" })).toBeVisible();
  if (phone) await expect(panel(page)).toBeHidden();
  else await page.keyboard.press("Escape");
  await page.getByRole("switch", { name: "Show the chat button" }).click();
  await expect(button(page)).toHaveCount(0);
});

test("how it searched stays readable below the answer, and its posters open titles", async ({ page, open, phone }) => {
  await open("/");
  await button(page).click();
  await panel(page).getByRole("button", { name: "Something funny under 100 minutes" }).click();
  const how = panel(page).locator("details.how");
  await expect(how.locator("summary")).toHaveText("How I searched · qwen3:8b · 9 s");
  await expect(how.getByText("Reading your diary")).toBeHidden();
  await how.locator("summary").click();
  await expect(how.getByText("Reading your diary")).toBeVisible();
  await expect(how.getByText("Didn't work")).toHaveCount(1);
  await how.getByRole("link", { name: "Open Snow on Mars" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Snow on Mars" })).toBeVisible();
  if (phone) await expect(panel(page)).toBeHidden();
  else await expect(panel(page)).toBeVisible();
});

test("the chat's settings save themselves, an admin picks the model", async ({ page, open }) => {
  await open("/settings/chat");
  await expect(page.getByRole("progressbar", { name: "Search by meaning" })).toBeVisible();
  await page.getByRole("switch", { name: "Only what I can watch right now" }).click();
  await page.getByRole("switch", { name: "Use my diary" }).click();
  await page.getByRole("radio", { name: "8" }).check({ force: true });
  await page.getByLabel("Always keep in mind").fill("No horror");
  await page.getByLabel("Language model").selectOption("gemma3:12b");
  await expect(page.getByText("Saved")).toBeVisible();
  await expect(page.getByText("It knows what 900 of 900 titles")).toBeVisible({ timeout: 10000 }); // looks again by itself
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Always keep in mind")).toHaveValue("No horror");
  await expect(page.getByLabel("Language model")).toHaveValue("gemma3:12b");
  await expect(page.getByRole("switch", { name: "Only what I can watch right now" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Use my diary" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "8" })).toBeChecked();
});

test("without a language model there is no chat, and the switches say why", async ({ page, open }) => {
  await open("/settings/chat");
  await page.route("**/api/meta", (route) => route.fulfill({ json: { fields: [], sources: [], providers: [], region: "DE", themes: [], notifier: false, llm: false } }));
  await page.reload();
  await expect(page.getByRole("switch", { name: "Show the chat button" })).toBeDisabled();
  await expect(page.getByText("There is no language model yet.").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Set one up" })).toHaveAttribute("href", "/settings/model");
  await expect(button(page)).toHaveCount(0);
});
