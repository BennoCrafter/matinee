import { expect, test } from "./app";

test("the first provider: connect it, then pick a model for the chat", async ({ page, open }) => {
  await open("/settings/ai", { noModel: true });
  await page.getByRole("radio", { name: /OpenAI Online/ }).check({ force: true });
  await expect(page.getByLabel("Address")).toHaveValue("https://openai.example/v1");
  const link = page.getByRole("link", { name: "Get a key at openai.example" });
  await expect(link).toHaveAttribute("href", "https://openai.example/keys");
  await expect(link).toHaveAttribute("rel", "noreferrer");
  await page.getByLabel("API key").fill("secret");
  await page.getByRole("button", { name: "Connect", exact: true }).click();

  await page.getByRole("button", { name: "Choose a model: Chat" }).click();
  await expect(page.getByText("go to OpenAI, and so does the diary")).toBeVisible();
  await expect(page.getByText("21 more, use the search.")).toBeVisible();
  await page.getByLabel("Search models").fill("large-57");
  await page.getByRole("radio", { name: /large-57/ }).check();
  await page.getByRole("button", { name: "Use large-57" }).click();
  await expect(page.getByText("large-57 · OpenAI")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Show the chat button" })).toBeEnabled(); // there is a chat now
});

test("a local provider needs no key, an address that doesn't answer says so in place", async ({ page, open }) => {
  await open("/settings/ai", { noModel: true });
  await page.getByRole("radio", { name: /Ollama/ }).check({ force: true });
  await expect(page.getByLabel("API key")).toHaveCount(0);
  await page.getByLabel("Address").fill("http://nowhere.local:11434");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("nowhere.local:11434 can't be reached");
  await page.getByLabel("Address").fill("http://localhost:11434");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("button", { name: "Choose a model: Chat" }).click();
  await expect(page.getByRole("radio", { name: /embeddinggemma/ })).toBeDisabled();
  await expect(page.getByText("12.2B · Chat")).toBeVisible();
});

test("every job has its own model, and a removed provider leaves its jobs open", async ({ page, open }) => {
  await open("/settings/ai");
  await expect(page.getByText("It knows what 900 of 900 titles")).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "Test the models" }).click();
  await expect(page.getByText("qwen3:8b, embeddinggemma answered")).toBeVisible();

  await page.getByRole("button", { name: "Add a provider" }).click();
  await page.getByRole("radio", { name: /OpenAI Online/ }).check({ force: true });
  await page.getByLabel("API key").fill("secret");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("button", { name: "Choose a model: Suggestions" }).click();
  await page.getByLabel("Provider").selectOption("OpenAI");
  await page.getByRole("radio", { name: "large-1", exact: false }).first().check();
  await page.getByRole("button", { name: "Use large-1" }).click();
  await expect(page.getByText("large-1 · OpenAI")).toBeVisible();
  await expect(page.getByText("qwen3:8b · Ollama")).toBeVisible();

  await page.getByRole("button", { name: "Change OpenAI" }).click();
  await page.getByRole("button", { name: "Remove this provider" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("The same as in the chat")).toBeVisible();

  await page.getByRole("button", { name: "Choose a model: Search by meaning" }).click();
  await page.getByRole("button", { name: "Turn the search by meaning off" }).click();
  await expect(page.getByText("It knows what 900")).toHaveCount(0);
  await page.getByRole("switch", { name: "Use AI in matinee" }).click();
  await expect(page.getByRole("switch", { name: "Show the chat button" })).toBeDisabled();
});

test("settings are grouped, parts have their own address, and only admins see the providers", async ({ page, open, phone }) => {
  await open("/settings");
  const nav = page.getByRole("navigation", { name: "Settings", exact: true });
  await expect(nav.getByRole("heading")).toHaveText(["You", "Household"]);
  await page.goto("/settings/ai");
  const parts = page.getByRole("navigation", { name: phone ? "On this page" : "Settings", exact: true });
  await parts.getByRole("link", { name: "Claude access", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/ai\/claude$/);
  await expect(page.getByRole("heading", { name: "Claude access" })).toBeInViewport();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Claude access" })).toBeInViewport();
  await page.goto("/settings/plugins");
  await expect(page.getByRole("switch", { name: "Jellyfin" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Language model" })).toHaveCount(0);
});

test("someone who isn't an admin sees no providers", async ({ page, open }) => {
  await open("/settings/ai", { admin: false, noModel: true });
  await expect(page.getByText("An admin can set one up.").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Providers" })).toHaveCount(0);
});

test("the search finds a setting by its name and opens the part it is in", async ({ page, open }) => {
  await open("/settings", { admin: false });
  const search = page.getByRole("searchbox", { name: "Search settings" });
  const found = page.locator(".settings-found");
  await search.fill("half st");
  await found.getByRole("link", { name: "Half stars" }).click();
  await expect(page).toHaveURL(/\/settings\/appearance\/ratings$/);
  await expect(page.getByRole("heading", { name: "Ratings" })).toBeInViewport();
  await page.goto("/settings");
  await search.fill("providers");
  await expect(found).toHaveText("No setting found."); // only an admin has these
  await search.fill("password");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/settings\/account\/password$/);
});

test("a profile picture can be added and removed", async ({ page, open }) => {
  await open("/settings/account");
  const dot = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/me/picture") && r.headers()["content-type"] === "image/jpeg");
  await page.locator('input[type="file"]').setInputFiles({ name: "me.png", mimeType: "image/png", buffer: dot });
  await sent;
  await expect(page.locator(".avatar.large img")).toBeVisible();
  await page.getByRole("button", { name: "Remove picture" }).click();
  await expect(page.locator(".avatar.large img")).toHaveCount(0);
});
