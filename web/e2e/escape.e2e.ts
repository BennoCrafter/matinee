import { expect, sheet, test } from "./app";

test("Escape in a text field closes the entry sheet, and everything typed is saved", async ({ page, open }) => {
  await open("/title/movie-10");
  await page.getByRole("button", { name: "Watched", exact: true }).click();
  await sheet(page).getByLabel("Note").fill("typed a moment ago");
  await sheet(page).getByLabel("Tags").pressSequentially("ferry"); // no comma yet
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await page.goto("/diary");
  const entry = page.getByRole("button", { name: /A Quiet Harbour/ }).first();
  await expect(entry).toContainText("typed a moment ago");
  await expect(entry).toContainText("#ferry");
});

test("Escape closes only what is on top, and a question counts as cancelled", async ({ page, open }) => {
  await open("/diary");
  const chat = page.getByRole("dialog", { name: "Ask matinee" });
  const question = page.getByRole("dialog", { name: "Delete this entry?" });
  const wide = (page.viewportSize()?.width ?? 0) > 859;
  if (wide) await page.getByRole("button", { name: "Ask matinee" }).click(); // stays open beside the page
  await page.getByRole("button", { name: /Marzipan Heist/ }).first().click();
  await sheet(page).getByRole("button", { name: "Delete entry" }).click();
  await expect(question).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur()); // the focus is nowhere
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await page.waitForTimeout(400); // whatever else would close had the time to
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole("button", { name: /Marzipan Heist/ }).first()).toBeVisible();
  if (!wide) return;
  await page.waitForTimeout(400);
  await expect(chat).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
});

test("Escape closes the search, on Start and on other pages", async ({ page, open, phone }) => {
  await open("/");
  await page.locator("#search-start").click();
  await page.keyboard.type("harbour");
  await expect(page.locator(".panel .hit")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".panel")).toHaveCount(0);
  await page.goto("/watchlist");
  await page.locator(phone ? ".dock-search" : ".sidebar button").click();
  await page.locator("#search-overlay").fill("harbour");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.overlay")).toBeHidden();
});
