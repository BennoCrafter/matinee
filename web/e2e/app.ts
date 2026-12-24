import { test as base, expect, type Page } from "@playwright/test";
import { createFake, fakeImage } from "./fake-api";

export { expect };

type FakeOptions = Parameters<typeof createFake>[0];

/** Opens a page of the app with its own server state. `image` replaces every picture. */
type Open = (path: string, options?: FakeOptions & { image?: string }) => Promise<void>;

export const test = base.extend<{ open: Open; phone: boolean }>({
  phone: async ({ viewport }, use) => use((viewport?.width ?? 0) < 860),
  open: async ({ page }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => {
      if (["error", "warning"].includes(m.type()) && !m.text().includes("status of 4")) problems.push(m.text());
    });
    await use(async (path, { image, ...options } = {}) => {
      const fake = createFake(options);
      await page.route("**/api/**", async (route) => {
        const request = route.request();
        const json = request.headers()["content-type"]?.includes("json");
        const answer = fake(request.method(), request.url(), json ? request.postDataJSON() : {});
        await route.fulfill({ status: answer.status, json: answer.body ?? null });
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
