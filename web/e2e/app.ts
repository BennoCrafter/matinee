import { test as base, expect, type Page } from "@playwright/test";
import { createFake, fakeImage } from "./fake-api";

export { expect };

type FakeOptions = Parameters<typeof createFake>[0];

/** Opens a page of the app with its own server state. `image` replaces every picture. */
type Open = (path: string, options?: FakeOptions & { image?: string }) => Promise<void>;

const LOCAL = ["127.0.0.1", "localhost"];

export const test = base.extend<{ open: Open; phone: boolean; problems: string[] }>({
  // A test never leaves this computer: links to streaming services open real apps on it.
  context: async ({ context }, use) => {
    await context.route((url) => !LOCAL.includes(url.hostname), (route) => route.abort());
    await context.addInitScript((local) => {
      const stop = (e: Event) => {
        const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
        if (!link || local.includes(link.hostname)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      window.addEventListener("click", stop, true);
      window.addEventListener("auxclick", stop, true);
      window.open = () => null;
    }, LOCAL);
    await use(context);
  },
  phone: async ({ viewport }, use) => use((viewport?.width ?? 0) < 860),
  problems: async ({}, use) => use([]),
  open: async ({ page, problems }, use) => {
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => {
      if (["error", "warning"].includes(m.type()) && !/status of (4|502)/.test(m.text())) problems.push(m.text());
    });
    await use(async (path, { image, ...options } = {}) => {
      const fake = createFake(options);
      await page.route("**/api/**", async (route) => {
        const request = route.request();
        const json = request.headers()["content-type"]?.includes("json");
        const answer = fake(request.method(), request.url(), json ? request.postDataJSON() : {});
        if (answer.lines) await route.fulfill({ body: answer.lines.map((line) => JSON.stringify(line)).join("\n") });
        else await route.fulfill({ status: answer.status, json: answer.body ?? null });
      });
      await page.route("**/img/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: image ?? fakeImage(route.request().url()) }));
      await page.goto(path);
    });
    expect(problems).toEqual([]);
  },
});

export const sheet = (page: Page) => page.getByRole("dialog", { name: "Diary entry" });

/** Taps the star that stands for a rating of 1 to 10. */
export async function rate(page: Page, rating: number) {
  const stars = sheet(page).locator(".stars-input");
  const box = await stars.boundingBox();
  if (!box) throw new Error("no stars");
  await stars.click({ position: { x: (box.width * (rating - 0.5)) / 10, y: box.height / 2 } });
}
