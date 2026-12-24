import { expect, test } from "./app";

test("the first language model: choose a provider, connect, pick a model", async ({ page, open }) => {
  await open("/settings/model", { noModel: true });
  await page.getByRole("radio", { name: /OpenAI Online/ }).check({ force: true });
  await expect(page.getByLabel("Address")).toHaveValue("https://openai.example/v1");
  await expect(page.getByText("the diary go to OpenAI.")).toBeVisible();
  const link = page.getByRole("link", { name: "Get a key at openai.example" });
  await expect(link).toHaveAttribute("href", "https://openai.example/keys");
  await expect(link).toHaveAttribute("rel", "noreferrer");

  await page.getByLabel("API key").fill("secret");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("21 more, use the search.")).toBeVisible();
  await page.getByLabel("Search models").fill("large-57");
  await page.getByRole("radio", { name: /large-57/ }).check();
  await page.getByRole("button", { name: "Use large-57" }).click();
  await expect(page.getByRole("switch", { name: "Use the language model" })).toBeChecked();
  await expect(page.getByText("OpenAI · openai.example")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask matinee" })).toBeVisible(); // there is a chat now
});

test("a local provider needs no key, an address that doesn't answer says so in place", async ({ page, open }) => {
  await open("/settings/model", { noModel: true });
  await page.getByRole("radio", { name: /Ollama/ }).check({ force: true });
  await expect(page.getByLabel("API key")).toHaveCount(0);
  await expect(page.getByText(/diary go to/)).toHaveCount(0);
  await page.getByLabel("Address").fill("http://nowhere.local:11434");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("nowhere.local:11434 can't be reached");
  await page.getByLabel("Address").fill("http://localhost:11434");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("radio", { name: /embeddinggemma/ })).toBeDisabled();
  await expect(page.getByText("12.2B · Chat")).toBeVisible();
});

test("a configured model is tested, switched off and changed", async ({ page, open }) => {
  await open("/settings/model");
  await expect(page.getByText("It knows what 900 of 900 titles")).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "Test" }).click();
  await expect(page.getByText("qwen3:8b and embeddinggemma answered")).toBeVisible();

  const toggle = page.getByRole("switch", { name: "Use the language model" });
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await toggle.click();

  await page.getByRole("button", { name: "Change the model for chat and suggestions" }).click();
  await page.getByRole("radio", { name: /LM Studio/ }).check({ force: true });
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("This server has no model for a chat yet.")).toBeVisible();
  await page.getByRole("radio", { name: /OpenAI Online/ }).check({ force: true });
  await page.getByLabel("API key").fill("secret");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("The search by meaning stays on localhost:11434.")).toBeVisible();
  await page.getByRole("radio", { name: "large-1", exact: false }).first().check();
  await page.getByRole("button", { name: "Use large-1" }).click();
  await expect(page.getByText("OpenAI · openai.example")).toBeVisible();
  await expect(page.getByText("Ollama · localhost:11434")).toBeVisible();
});

test("the search by meaning moves to another server, and goes off", async ({ page, open }) => {
  await open("/settings/model");
  await page.getByRole("button", { name: "Change the model for the search by meaning" }).click();
  await expect(page.getByRole("radio", { name: /embeddinggemma/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /qwen3/ })).toBeDisabled();
  await page.getByRole("radio", { name: "Another server" }).check({ force: true });
  await page.getByRole("radio", { name: /LM Studio/ }).check({ force: true });
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("radio", { name: /nomic/ }).check();
  await page.getByRole("button", { name: "Use nomic-embed-text" }).click();
  await expect(page.getByText("LM Studio · localhost:1234")).toBeVisible();
  await page.getByRole("button", { name: "Change the model for the search by meaning" }).click();
  await page.getByRole("button", { name: "Turn the search by meaning off" }).click();
  await expect(page.getByRole("button", { name: "Set up" })).toBeVisible();
});

test("settings are grouped, and only admins see the language model", async ({ page, open }) => {
  await open("/settings");
  const nav = page.getByRole("navigation", { name: "Settings", exact: true });
  await expect(nav.getByRole("heading")).toHaveText(["You", "Household", "Data"]);
  await page.goto("/settings/plugins");
  await expect(page.getByRole("switch", { name: "Jellyfin" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Language model" })).toHaveCount(0);
});

test("someone who isn't an admin gets no link to the language model", async ({ page, open }) => {
  await open("/settings/chat", { admin: false, noModel: true });
  await expect(page.getByText("An admin can set one up.")).toBeVisible();
  await expect(page.locator('a[href="/settings/model"]')).toHaveCount(0);
});
