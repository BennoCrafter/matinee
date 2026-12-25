import { expect, sheet, test } from "./app";

test("Cmd+K focuses the field on Start and opens the overlay elsewhere", async ({ page, open, phone }) => {
  test.skip(phone, "no keyboard");
  await open("/");
  await expect(page.getByRole("heading", { name: "For you" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator("#search-start")).toBeFocused();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.goto("/lists");
  await expect(page.getByRole("heading", { name: "Watchlist" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator("#search-overlay")).toBeFocused();
  await page.keyboard.type("mars");
  await page.getByRole("dialog").getByText("Snow on Mars").waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Snow on Mars" })).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the search button on a phone opens a full page, a show is logged with its next episode", async ({ page, open, phone }) => {
  test.skip(!phone, "phone only");
  await open("/lists");
  await page.locator(".dock-search").click();
  await expect(page.locator("#search-overlay")).toBeFocused();
  expect((await page.locator(".overlay").boundingBox())?.height).toBeGreaterThan(840);
  await page.locator("#search-overlay").fill("orbit");
  await page.getByRole("button", { name: "Log the next episode of Postcards from Orbit" }).click();
  await expect(sheet(page).getByText("S1 E1 · Stamp")).toBeVisible();
});

test("a title saved from the search is on the watchlist, filters narrow the list", async ({ page, open }) => {
  await open("/");
  await page.locator("#search-start").fill("marzipan");
  await page.getByRole("button", { name: "Marzipan Heist on the watchlist" }).click();
  await page.getByRole("link", { name: "Lists", exact: true }).filter({ visible: true }).click();
  const tiles = page.locator(".grid li");
  await expect(tiles).toHaveCount(4);
  await page.getByRole("button", { name: "Films" }).click();
  await expect(tiles).toHaveCount(3);
  await page.getByRole("button", { name: "Watchable now" }).click();
  await expect(tiles).toHaveCount(1);
  await page.getByRole("button", { name: "Shows" }).click();
  await expect(page.getByText("Nothing on the list fits these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(tiles).toHaveCount(4);
});

test("a list is made for two, gets a title and is deleted again", async ({ page, open }) => {
  await open("/lists");
  await expect(page.getByRole("link", { name: /Worth crying over/ })).toContainText("by Joba");
  await page.getByRole("button", { name: "New list" }).click();
  const form = page.getByRole("dialog", { name: "New list" });
  await form.getByLabel("Name").fill("Rainy Sundays");
  await form.getByRole("switch", { name: "Joba" }).check();
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rainy Sundays" })).toBeVisible();
  await expect(page.getByText("Robin, Joba")).toBeVisible();
  await page.goto("/title/movie-13");
  await page.getByRole("button", { name: "Lists", exact: true }).click();
  await page.getByRole("switch", { name: "Rainy Sundays" }).check();
  await page.getByRole("button", { name: "Done" }).click();
  await page.goto("/lists/3");
  await expect(page.locator(".grid li")).toHaveCount(1);
  await page.getByRole("button", { name: "Edit list" }).click();
  await page.getByRole("button", { name: "Delete list" }).click();
  await page.getByRole("dialog", { name: "Delete Rainy Sundays?" }).getByRole("button", { name: "Delete list" }).click();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(page.getByRole("link", { name: /Rainy Sundays/ })).toHaveCount(0);
});

test("the diary groups episodes, loads older entries, shows a month and someone else's diary", async ({ page, open }) => {
  await open("/diary");
  const group = page.locator("details", { hasText: "S1 E4–5" });
  await expect(group).toContainText("2 episodes");
  await group.locator("summary").click();
  await expect(group.getByRole("button", { name: /S1 E5 · Relief/ })).toBeVisible();
  await expect(page.locator(".day")).not.toHaveCount(0);
  await page.locator(".credit").scrollIntoViewIfNeeded();
  await expect(page.getByText("No date")).toBeAttached();

  await page.getByRole("radio", { name: "Calendar" }).check({ force: true });
  await expect(page.locator(".calendar > div").nth(27)).toBeVisible();

  await page.getByRole("radio", { name: "Timeline" }).check({ force: true });
  await page.getByRole("button", { name: "Joba", exact: true }).click();
  await expect(page.getByText("Joba's note")).toBeVisible();
  await expect(page.locator("button.entry-text")).toHaveCount(0);
});

test("a theme colours the whole app, also before anything has loaded, and can stay dark", async ({ page, open }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open("/settings/appearance");
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.getByRole("radio", { name: "Gruvbox" }).check({ force: true });
  await expect.poll(background).toBe("rgb(251, 241, 199)");
  const saved = page.waitForResponse("**/api/me/settings");
  await page.getByRole("radio", { name: "Dark", exact: true }).check({ force: true });
  await saved;
  await expect.poll(background).toBe("rgb(40, 40, 40)");
  await page.route("**/api/**", () => {}); // the server never answers
  await page.reload();
  expect(await background()).toBe("rgb(40, 40, 40)");
  await expect(page.locator('meta[name="theme-color"]').first()).toBeAttached();
});

test("the size of the posters on the watchlist changes in place and is remembered", async ({ page, open }) => {
  await open("/lists");
  const poster = page.locator(".grid .poster").first();
  await expect(poster).toBeVisible();
  const width = async () => (await poster.boundingBox())?.width ?? 0;
  const before = await width();
  const smaller = page.getByRole("button", { name: "Smaller posters" });
  await smaller.click();
  expect(await width()).toBeLessThan(before);
  await smaller.click();
  await expect(smaller).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator(".grid strong")).toHaveCount(0);
  await expect(page.locator(".grid").getByRole("link", { name: "A Quiet Harbour" })).toBeVisible(); // still has its name
  await page.reload();
  await expect(page.locator(".grid.size-0")).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Larger posters" }).click();
  expect(await width()).toBeGreaterThan(before);
});

test("settings save themselves and change the app at once", async ({ page, open }) => {
  await open("/settings/appearance");
  await page.getByRole("radio", { name: "1 to 10" }).check({ force: true });
  await page.getByRole("radio", { name: "Wide picture" }).check({ force: true });
  await page.getByRole("radio", { name: "Own colour" }).check({ force: true });
  await page.getByRole("radio", { name: "Colour 7" }).check({ force: true });
  await expect(page.getByText("Saved")).toBeVisible();
  const saved = page.waitForResponse("**/api/me/settings");
  await page.getByRole("radio", { name: "Deutsch" }).check({ force: true });
  await saved;
  await expect(page.getByRole("heading", { name: "Aussehen" })).toBeVisible();
  await page.goto("/title/tv-1");
  await expect(page.locator(".hero-stage")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Deine Bewertung der Serie" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/tinted/);
});

test("the order of sources moves with the buttons and keeps the focus", async ({ page, open }) => {
  await open("/settings/streaming");
  const down = page.getByRole("button", { name: "Move Jellyfin down" });
  await down.click();
  await expect(page.locator(".sources strong")).toHaveText(["Streaming services", "Jellyfin", "magpie"]);
  await expect(down).toBeFocused();
  await expect(page.getByText("Not set up yet")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search services" }).fill("channel 47");
  await page.getByRole("checkbox", { name: "Channel 47" }).check();
  await expect(page.getByText("Saved")).toBeVisible();
});

test("moods, plugins, import and tokens", async ({ page, open }) => {
  await open("/settings/diary");
  await page.getByRole("button", { name: "Add a mood" }).click();
  await page.getByLabel("Emoji").last().fill("🦊");
  await page.getByLabel("Name of the mood").last().fill("Sly");
  await expect(page.getByText("Saved")).toBeVisible();
  await expect(page.getByLabel("Name of the mood").last()).toBeFocused();

  await page.goto("/settings/plugins");
  await page.getByLabel("API key").fill("secret");
  await page.getByRole("button", { name: "Test" }).first().click();
  await expect(page.getByText("TMDB answered: the key works")).toBeVisible();

  await page.goto("/settings/diary/import");
  await page.locator("input[type=file]").setInputFiles({ name: "letterboxd.zip", mimeType: "application/zip", buffer: Buffer.from("PK") });
  await expect(page.getByText("Unknown Reel (1931)")).toBeVisible({ timeout: 8000 });

  await page.goto("/settings/ai/claude");
  await page.getByLabel("Name of the token").fill("Test");
  await page.getByRole("button", { name: "Create token" }).click();
  await expect(page.getByLabel("Command for Claude Code")).toHaveValue('claude mcp add --transport http matinee http://matinee.local/mcp --header "Authorization: Bearer mt_example"');
  await page.getByRole("button", { name: "Revoke" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("Laptop", { exact: true })).toHaveCount(0);
});

test("first run and login", async ({ page, open }) => {
  await open("/", { setup: true, empty: true });
  await page.getByLabel("Name").fill("Robin");
  await page.getByLabel("Password").fill("testtest1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Robin" })).toBeVisible();
});

test("a wrong password says so", async ({ page, open }) => {
  await open("/diary", { signedIn: false });
  await page.getByLabel("Name").fill("Robin");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Wrong name or password")).toBeVisible();
  await page.getByLabel("Password").fill("testtest1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Diary" })).toBeVisible();
});

test("no page scrolls sideways on a narrow phone, and targets are big enough", async ({ page, open, phone }) => {
  test.skip(!phone, "phone only");
  await page.setViewportSize({ width: 360, height: 740 });
  await open("/", { settings: { lang: "de", scale: "ten" } });
  for (const path of ["/", "/lists", "/lists/1", "/diary", "/title/tv-1", "/title/movie-13", ...["", "/appearance", "/streaming", "/chat", "/diary", "/notifications", "/import", "/claude", "/account", "/people", "/model", "/plugins", "/about"].map((s) => `/settings${s}`)]) {
    await page.goto(path);
    await expect(page.locator("main h1").filter({ visible: true }).first()).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("main button, main a:not(.prose a), main summary, .dock a, .dock button")]
        .map((el) => ({ text: el.textContent || el.getAttribute("aria-label"), box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.width && (box.height < 44 || box.width < 44))
        .map(({ text, box }) => `${text} ${box.width}x${box.height}`),
    );
    expect(small, path).toEqual([]);
  }
});

test("a trailer loads when it is played and is gone when it is closed", async ({ page, open }) => {
  const asked: string[] = [];
  // answered here, so YouTube is never asked
  await page.route("https://www.youtube-nocookie.com/**", (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<p>video</p>" });
  });
  await open("/title/movie-10");
  const button = page.getByRole("button", { name: "Trailer" });
  const player = page.getByRole("dialog", { name: "A Quiet Harbour | Official Trailer" });
  const video = page.locator("iframe");
  await expect(button).toBeVisible();
  await expect(video).toHaveCount(0);
  expect(asked).toEqual([]);

  await button.click();
  const url = "https://www.youtube-nocookie.com/embed/abc_DEF-123?autoplay=1&playsinline=1&rel=0";
  await expect(video).toHaveAttribute("src", url);
  await expect(video).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  await expect(player.getByRole("link", { name: "Open on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=abc_DEF-123");
  const box = await video.boundingBox();
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(16 / 9, 1);
  await expect(player.getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
  await player.getByRole("button", { name: "Close" }).click();
  await expect(video).toHaveCount(0);
  await expect(button).toBeFocused();

  await button.click();
  await expect(video).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(player).toBeHidden();
  await expect(video).toHaveCount(0);

  await page.goto("/title/movie-13"); // has none
  await expect(page.getByRole("button", { name: "Log", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cast" })).toBeVisible();
  await expect(button).toHaveCount(0);
});

test("a click counts while a page is still gliding in", async ({ page, open, phone }) => {
  await open("/");
  await page.locator('main a[href^="/title/"]:visible').first().click();
  await expect(page).toHaveURL(/\/title\//);
  const box = await page.locator(phone ? '.dock a[href="/"]' : "a.brand").boundingBox();
  await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
  await expect(page).toHaveURL(/:\d+\/$/, { timeout: 1000 });
});

test("the suggestions are chosen again on request and at the time of the settings", async ({ page, open }) => {
  await open("/");
  await expect(page.getByText("On the list “Together”")).toBeVisible();
  await expect(page.getByText("The mix changes")).toBeHidden();
  await page.getByText("How these are chosen").click();
  await expect(page.getByText("The mix changes")).toBeVisible();
  await page.getByRole("button", { name: "Suggest others" }).click();
  await expect(page.getByText("Something calm for once")).toBeVisible();
  await expect(page.getByText("On the list “Together”")).toHaveCount(0);
  await expect(page.getByText("A language model then picked")).toBeVisible();
  await page.goto("/settings/ai/suggestions");
  const clock = page.getByLabel("Pick new ones every day at");
  await expect(clock).toHaveValue("17:00");
  const saved = page.waitForRequest((r) => r.url().endsWith("/me/settings") && r.postDataJSON().ai_at === "20:15");
  await clock.fill("20:15");
  await clock.blur();
  await saved;
});

test("the year leads to its months and to the recap", async ({ page, open }) => {
  const year = new Date().getFullYear();
  await open("/diary");
  await page.getByRole("radio", { name: "Year" }).check({ force: true });
  await page.getByRole("link", { name: `Your ${year}` }).click();
  const story = page.getByRole("dialog", { name: `Your ${year}` });
  await expect(story.getByText("Here's what you've watched so far.")).toBeAttached();
  await story.getByRole("button", { name: "Next screen" }).click();
  await expect(story.getByText("199 hours")).toBeAttached();
  await page.keyboard.press("ArrowLeft");
  await expect(story.getByRole("button", { name: "Previous screen" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(story).toHaveCount(0);
  await page.getByRole("button", { name: /^January/ }).click();
  await expect(page.getByRole("heading", { name: `January ${year}` })).toBeVisible();
});
