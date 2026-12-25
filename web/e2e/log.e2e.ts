import type { Page } from "@playwright/test";
import { expect, rate, sheet, test } from "./app";

test("log a film from the search on Start, rate it, find it in the diary", async ({ page, open }) => {
  await open("/");
  const field = page.getByRole("searchbox", { name: "Search films and shows" });
  await field.click();
  await expect(field).toBeFocused();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator(".panel").getByText("Too Much Salt")).toBeVisible(); // up next, before typing
  await field.fill("harbour");
  await page.getByRole("button", { name: "Log A Quiet Harbour" }).click();

  await expect(sheet(page).getByRole("switch", { name: "Watched on" })).toBeChecked();
  await rate(page, 7);
  await expect(sheet(page).getByRole("slider", { name: "Rating" })).toHaveAttribute("aria-valuetext", "3.5 out of 5 stars");
  await sheet(page).getByRole("button", { name: "Calm" }).click();
  await sheet(page).getByLabel("Note").fill("Worth the wait.");
  await sheet(page).getByLabel("Tags").fill("ferry, rain,");
  await sheet(page).getByLabel("Watched with").fill("Joba");
  await sheet(page).getByRole("button", { name: "Save entry" }).click(); // right after typing: nothing may get lost
  await expect(sheet(page)).toBeHidden();

  await page.getByRole("link", { name: "Diary" }).filter({ visible: true }).first().click();
  const entry = page.getByRole("button", { name: /A Quiet Harbour/ }).first();
  await expect(entry).toContainText("Worth the wait.");
  await expect(entry).toContainText("😌");
  await expect(entry).toContainText("#ferry · #rain · Watched with: Joba");
  await expect(entry.getByRole("img", { name: "3.5 out of 5 stars" })).toBeVisible();
});

test("the rating works with the keyboard and can be cleared", async ({ page, open }) => {
  await open("/title/movie-10");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  const slider = sheet(page).getByRole("slider", { name: "Rating" });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("2");
  await expect(slider).toBeFocused();
  await sheet(page).getByRole("button", { name: "Clear rating" }).click();
  await expect(slider).toHaveValue("0");
});

test("logging the next episode on Start is one tap, a comment can follow", async ({ page, open }) => {
  await open("/");
  await page.getByRole("button", { name: "Log The Lighthouse Shift S2 E2" }).click();
  await expect(page.getByRole("button", { name: "Log The Lighthouse Shift S2 E3" })).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await page.getByRole("button", { name: "Rate or comment" }).click();
  await expect(sheet(page).getByText("S2 E2 · A Visitor")).toBeVisible();
});

test("an episode is commented from its row, whether it has an entry or not", async ({ page, open }) => {
  await open("/title/tv-1");
  await page.getByText("Dark Glass").click();
  await page.getByRole("listitem").filter({ hasText: "Dark Glass" }).getByRole("button", { name: "Rate or comment" }).click();
  await expect(sheet(page).getByText("S2 E4 · Dark Glass")).toBeVisible();
  await sheet(page).getByLabel("Note").fill("That ending.");
  await sheet(page).getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("button", { name: "Episode 4, Dark Glass: seen" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".own").getByText("That ending.")).toBeVisible();
});

test("closing the form asks before it throws away what was typed, and logs nothing", async ({ page, open }) => {
  await open("/title/movie-10");
  const log = page.getByRole("button", { name: "Log", exact: true });
  await log.click();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await log.click();
  await sheet(page).getByLabel("Note").fill("half a thought");
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  const question = page.getByRole("dialog", { name: "Discard this entry?" });
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet(page).getByLabel("Note")).toHaveValue("half a thought");
  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(log).toBeVisible();
});

test("a film without a date goes to the end of the diary", async ({ page, open }) => {
  await open("/title/movie-10");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await sheet(page).getByRole("switch", { name: "Watched on" }).uncheck({ force: true });
  await expect(sheet(page).getByLabel("Date", { exact: true })).toHaveCount(0);
  await sheet(page).getByRole("button", { name: "Save entry" }).click();
  await expect(page.locator(".own").getByText("No date")).toBeVisible();
});

for (const [answer, second] of [["All up to here", "true"], ["Only this one", "false"], ["Cancel", "false"]] as const)
  test(`earlier unseen episodes: ${answer}`, async ({ page, open }) => {
    await open("/title/tv-1");
    const episode = (name: string) => page.getByRole("button", { name: `${name}: seen` });
    await episode("Episode 4, Dark Glass").click();
    const question = page.getByRole("dialog", { name: "Mark the earlier episodes as seen too?" });
    await question.getByRole("button", { name: answer }).click();
    await expect(episode("Episode 4, Dark Glass")).toHaveAttribute("aria-pressed", answer === "Cancel" ? "false" : "true");
    await expect(episode("Episode 2, A Visitor")).toHaveAttribute("aria-pressed", second);
  });

test("no question when nothing earlier is missing", async ({ page, open }) => {
  await open("/title/tv-1");
  await page.getByRole("button", { name: "Episode 2, A Visitor: seen" }).click();
  await expect(page.getByText("S2 E2 is in your diary")).toBeVisible();
});

test("a rated episode asks before it becomes unseen, and the button keeps the focus", async ({ page, open }) => {
  await open("/title/tv-1");
  const tick = page.getByRole("button", { name: "Episode 1, Low Tide: seen" });
  await tick.click();
  const question = page.getByRole("dialog", { name: "Mark the episode as unseen?" });
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(tick).toHaveAttribute("aria-pressed", "true");
  await tick.press("Enter"); // Safari doesn't focus what the mouse clicks
  await question.getByRole("button", { name: "Mark as unseen" }).click();
  await expect(tick).toHaveAttribute("aria-pressed", "false");
  await expect(tick).toBeFocused();
});

test("a whole season can be marked seen and unseen", async ({ page, open }) => {
  await open("/title/tv-1");
  await page.getByRole("button", { name: "Mark all as seen" }).click();
  await expect(page.getByText("4 of 6 seen")).toBeVisible();
  await page.getByRole("button", { name: "Mark all as unseen" }).click();
  await page.getByRole("button", { name: "Mark as unseen", exact: true }).click();
  await expect(page.getByText("0 of 6 seen")).toBeVisible();
});

test("deleting: a plain entry can be undone, a rated one asks first", async ({ page, open }) => {
  await open("/diary");
  const plain = page.getByRole("button", { name: /Kitchen Nights/ });
  await plain.click();
  await sheet(page).getByRole("button", { name: "Delete entry" }).click();
  await expect(plain).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(plain).toBeVisible();

  await page.getByRole("button", { name: /Marzipan Heist/ }).first().click();
  await sheet(page).getByRole("button", { name: "Delete entry" }).click();
  await page.getByRole("dialog", { name: "Delete this entry?" }).getByRole("button", { name: "Cancel" }).click();
  await expect(sheet(page)).toBeVisible();
});

test("a failed save says so and can be repeated", async ({ page, open }) => {
  await open("/title/movie-12");
  await page.locator(".own button").first().click();
  await page.route("**/api/entries/*", (route) => route.fulfill({ status: 400, json: { error: "Something went wrong" } }), { times: 1 });
  await rate(page, 10);
  await sheet(page).getByRole("button", { name: "Not saved, try again" }).click();
  await expect(sheet(page).getByText("Saved")).toBeVisible();
});

for (const by of ["poster", "name"] as const)
  test(`the ${by} in the entry sheet opens the title, and what was just typed is saved`, async ({ page, open }) => {
    await open("/diary");
    await page.getByRole("button", { name: /Marzipan Heist/ }).first().click();
    await sheet(page).getByLabel("Note").fill("typed a moment ago");
    if (by === "poster") await sheet(page).getByRole("link", { name: "Open Marzipan Heist" }).click();
    else await sheet(page).getByRole("link", { name: "Marzipan Heist", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Marzipan Heist" })).toBeVisible();
    await expect(sheet(page)).toBeHidden();
    await expect(page.locator(".own").getByText("typed a moment ago")).toBeVisible();
  });

test("the title page keeps what is done apart from what can be done", async ({ page, open }) => {
  await open("/title/movie-10");
  const status = page.locator(".seen-line");
  const log = page.getByRole("button", { name: "Log", exact: true });
  await expect(log).toBeVisible();
  await expect(status).toHaveCount(0);
  await log.click();
  await sheet(page).getByRole("button", { name: "Save entry" }).click();
  await expect(status).toContainText(/^Seen on \d+ \w+ \d{4}$/);
  await expect(page.getByRole("button", { name: "Log again" })).toBeVisible();
  await expect(log).toHaveCount(0);

  await page.goto("/title/movie-12"); // two entries, one without a date
  await expect(status).toContainText("2 times");
  await expect(status.getByRole("img", { name: "4.5 out of 5 stars" })).toBeVisible();

  await page.goto("/title/tv-1");
  await expect(status).toContainText(/^S2 E1 seen on /);
  await page.getByRole("button", { name: "Log S2 E2" }).click();
  await expect(status).toContainText(/^S2 E2 seen on /);
  await expect(page.getByRole("button", { name: "Log S2 E3" })).toBeVisible();
});

const status = (page: Page) => page.locator(".seen-line");
const whole = (page: Page) => sheet(page).getByRole("switch", { name: "Mark all episodes as seen" });

test("a whole show is logged with everything seen, and the diary says so", async ({ page, open }) => {
  await open("/title/tv-1");
  await page.getByRole("button", { name: "Log the whole show" }).click();
  await expect(sheet(page).getByText("Whole show")).toBeVisible();
  await expect(whole(page)).toBeChecked();
  await expect(sheet(page).getByRole("switch", { name: "Watched on" })).not.toBeChecked();
  await sheet(page).getByRole("switch", { name: "Watched on" }).check({ force: true });
  await rate(page, 9);
  await sheet(page).getByLabel("Note").fill("What a run.");
  await sheet(page).getByRole("button", { name: "Save entry" }).click();
  await expect(status(page)).toContainText(/Seen/);
  await expect(page.getByRole("slider", { name: "Your rating of the show" })).toHaveValue("9");
  await expect(page.getByRole("button", { name: /^Log S/ })).toHaveCount(0);
  await page.goto("/diary");
  await expect(page.getByRole("button", { name: /The Lighthouse Shift Whole show/ })).toContainText("What a run.");
  await expect(page.getByText("null")).toHaveCount(0);
});

test("a season is logged on its own, or not at all", async ({ page, open }) => {
  await open("/title/tv-1");
  const log = page.getByRole("button", { name: "Log season 2" });
  await log.click();
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  await expect(sheet(page)).toBeHidden();
  await log.click();
  await expect(sheet(page).getByText("Season 2")).toBeVisible();
  await whole(page).uncheck({ force: true });
  await sheet(page).getByRole("switch", { name: "Watched on" }).check({ force: true });
  await sheet(page).getByRole("button", { name: "Save entry" }).click();
  await expect(status(page)).toContainText(/^Season 2 logged on /);
  await expect(page.getByRole("button", { name: "Episode 2, A Visitor: seen" })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Extras" }).click();
  await page.getByRole("button", { name: "Log the specials" }).click(); // outside the order: nothing to mark
  await expect(sheet(page).getByText("Specials")).toBeVisible();
  await expect(whole(page)).toHaveCount(0);
});

test("stars on a show and a season make one entry each and offer a note", async ({ page, open }) => {
  await open("/title/tv-1");
  const show = page.getByRole("slider", { name: "Your rating of the show" });
  const own = page.locator(".own li");
  await expect(own.first()).toBeVisible();
  const before = await own.count();
  await show.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Rating saved")).toBeVisible();
  await expect(own.filter({ hasText: "Whole show" })).toHaveCount(1);
  await expect(own).toHaveCount(before + 1);
  await expect(show).toHaveValue("6");
  await page.getByRole("button", { name: "Add a note" }).click();
  await expect(sheet(page).getByText("Whole show")).toBeVisible();
  await expect(sheet(page).getByRole("slider", { name: "Rating" })).toHaveValue("6");
  await page.keyboard.press("Escape");

  const season = page.locator(".season");
  await page.getByRole("button", { name: "Season 1", exact: true }).click();
  await expect(season.getByRole("slider")).toHaveValue("8");
  await season.getByRole("button", { name: "Clear rating" }).click();
  await expect(page.getByText("Rating removed")).toBeVisible();
  await expect(season.getByRole("slider")).toHaveValue("0");
  await expect(own.filter({ hasText: "Season 1" })).toHaveCount(1); // the entry stays
});

test("the last episode offers to rate its season", async ({ page, open }) => {
  await open("/title/tv-2");
  await page.getByRole("button", { name: /^Log S1 E2/ }).click();
  await expect(page.getByText("S1 E2 is in your diary")).toBeVisible();
  await page.getByRole("button", { name: /^Log S1 E3/ }).click();
  await expect(page.getByText("Season finished: rate it too?")).toBeVisible();
  await page.locator(".capsule").getByRole("button", { name: "Season 1" }).click();
  await rate(page, 8);
  await sheet(page).getByRole("button", { name: "Save entry" }).click();
  await expect(page.locator(".season").getByRole("slider")).toHaveValue("8");
});

test("an undone deletion of a season's entry is still about that season", async ({ page, open }) => {
  await open("/title/tv-1");
  await page.getByRole("button", { name: "Extras" }).click();
  await page.getByRole("button", { name: "Log the specials" }).click();
  await sheet(page).getByRole("switch", { name: "Watched on" }).check({ force: true });
  await sheet(page).getByRole("button", { name: "Save entry" }).click();
  await page.locator(".own button").filter({ hasText: "Specials" }).click();
  await sheet(page).getByRole("button", { name: "Delete entry" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".own").getByText("Specials")).toBeVisible();
});
