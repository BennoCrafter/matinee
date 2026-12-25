import { expect, test } from "./app";

test("a click with the mouse opens a search result on Start", async ({ page, open, phone }) => {
  test.skip(phone, "a mouse");
  await open("/");
  await page.locator("#search-start").click();
  await page.keyboard.type("harbour");
  const box = await page.locator(".panel .hit-link").first().boundingBox();
  if (!box) throw new Error("no result");
  await page.mouse.move(box.x + 90, box.y + 20);
  await page.mouse.down();
  await page.waitForTimeout(80); // longer than a frame, as a finger is
  await expect(page.locator(".panel")).toBeVisible();
  await page.mouse.up();
  await expect(page).toHaveURL(/\/title\/movie-10$/);
  await page.goto("/");
  await page.locator("#search-start").click();
  await expect(page.locator(".panel")).toBeVisible();
  await page.mouse.click(1200, 700);
  await expect(page.locator(".panel")).toHaveCount(0);
});

test("every service, source and plugin can be pressed", async ({ page, open }) => {
  await open("/settings/streaming");
  const pressAll = async (selector: string) => {
    const switches = page.locator(selector);
    await expect(switches.first()).toBeVisible();
    for (let i = 0; i < (await switches.count()); i++) {
      const was = await switches.nth(i).isChecked();
      await switches.nth(i).click();
      expect(await switches.nth(i).isChecked()).toBe(!was);
      await switches.nth(i).click();
    }
  };
  await pressAll(".services input");
  await pressAll(".sources input");
  await page.goto("/settings/plugins");
  await pressAll("main input[role=switch]");
  await expect(page.getByRole("heading", { name: "Plugins", level: 1 })).toBeVisible();
});

test("the badge on a poster opens the title, its offers lead out of the app safely", async ({ page, open }) => {
  await open("/lists");
  await page.locator(".grid .badge").first().click();
  await expect(page.getByRole("heading", { name: "Where to watch" })).toBeVisible();
  await page.goto("/title/tv-1");
  // the search in magpie is in sight although other places are folded away
  await expect(page.getByRole("link", { name: "Search in magpie" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nordlicht+" })).toBeHidden();
  await page.locator("details.more summary").first().click();
  const offers = page.locator("a.offer"); // never followed: they open real apps
  await expect(offers).toHaveCount(7);
  for (const offer of await offers.all()) {
    await expect(offer).toHaveAttribute("href", /^https?:/);
    await expect(offer).toHaveAttribute("target", "_blank");
    await expect(offer).toHaveAttribute("rel", "noreferrer");
  }
});

test("an error in one part leaves the rest alone and can be tried again", async ({ page, open, problems }) => {
  await open("/");
  let broken = true;
  await page.route("**/api/titles/movie-10", async (route) => {
    if (!broken) return route.fallback();
    await route.fulfill({ json: { id: "movie-10", kind: "movie", title: "A Quiet Harbour", genres: [], lists: [], offers: null, entries: [], cast: [], seasons: [] } });
  });
  await page.goto("/title/movie-10");
  await expect(page.getByText("Something went wrong")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "A Quiet Harbour" })).toBeVisible();
  broken = false;
  await page.getByRole("link", { name: "Diary" }).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Diary" })).toBeVisible();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  broken = true;
  await page.goto("/title/movie-10");
  await expect(page.getByText("Something went wrong")).toBeVisible();
  broken = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Where to watch" })).toBeVisible();
  problems.length = 0; // they were the point
});
