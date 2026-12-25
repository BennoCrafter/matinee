// What has to hold for every poster and every theme colour: readable text, and a background that keeps still.
import type { Page } from "@playwright/test";
import themes from "./themes.json" with { type: "json" };
import { expect, test } from "./app";

const plain = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 3"><rect width="2" height="3" fill="${color}"/></svg>`;

/** The lowest contrast between a CSS colour and the pixels of a screenshot. */
const lowest = async (page: Page, variable: string, on: string, clip: { x: number; y: number; width: number; height: number }) => {
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(
    async ([png, variable, on]) => {
      const canvas = new OffscreenCanvas(40, 40);
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      const light = (d: Uint8ClampedArray, i = 0) => {
        const [r, g, b] = [d[i], d[i + 1], d[i + 2]].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const probe = document.createElement("i");
      probe.style.color = `var(${variable})`;
      document.querySelector(on)!.append(probe);
      context.fillStyle = getComputedStyle(probe).color;
      probe.remove();
      context.fillRect(0, 0, 40, 40);
      const text = light(context.getImageData(0, 0, 1, 1).data);
      context.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), 0, 0, 40, 40);
      const pixels = context.getImageData(0, 0, 40, 40).data;
      let worst = 21;
      for (let i = 0; i < pixels.length; i += 4) {
        const back = light(pixels, i);
        worst = Math.min(worst, (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05));
      }
      return worst;
    },
    [png, variable, on] as const,
  );
};

for (const scheme of ["light", "dark"] as const) {
  for (const poster of ["#fff", "#000", "#ff0", "#00f"])
    test(`text on a ${poster} poster is readable in ${scheme}`, async ({ page, open }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open("/title/movie-10", { image: plain(poster) });
      await expect(page.getByRole("heading", { name: "Where to watch" })).toBeVisible();
      await page.addStyleTag({ content: "main, .dock, .sidebar, .chat-button { visibility: hidden } .backdrop { visibility: visible }" });
      const clip = { x: 0, y: 0, width: 390, height: 800 };
      expect(await lowest(page, "--muted", ".detail", clip)).toBeGreaterThan(4.5);
      expect(await lowest(page, "--fg", ".detail", clip)).toBeGreaterThan(7);
    });

  test(`every theme colour keeps its contrast in ${scheme}`, async ({ page, open }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open("/settings/about");
    for (const color of ["#ffff00", "#0000ff", "#00ff00", "#ff0000", "#ffffff", "#000000", "#a3243b", "#a8841c"]) {
      await page.evaluate((c) => {
        document.documentElement.classList.add("tinted");
        document.documentElement.style.setProperty("--tint", c);
        document.body.replaceChildren(
          ...["bg", "card", "accent"].map((name, i) => Object.assign(document.createElement("div"), { style: `position:fixed;left:${i * 50}px;top:0;width:50px;height:50px;background:var(--${name})` })),
        );
      }, color);
      const on = (i: number) => ({ x: i * 50 + 5, y: 5, width: 40, height: 40 });
      for (const [text, back] of [["--fg", 0], ["--muted", 0], ["--muted", 1], ["--accent", 0], ["--accent", 1], ["--danger", 0], ["--danger", 1], ["--on-accent", 2]] as const)
        expect(await lowest(page, text, "body", on(back)), `${text} on ${back}, ${color}`).toBeGreaterThan(4.5);
    }
  });
}

for (const scheme of ["light", "dark"] as const)
  test(`a switch that is on looks on in every colour in ${scheme}`, async ({ page, open }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open("/settings/ai/chat");
    const on = page.getByRole("switch", { name: "Show the chat button" });
    const off = page.getByRole("switch", { name: "Also what I have already seen" });
    await expect(on).toBeChecked();
    /** How colourful the middle of the switch is, and its contrast to the page beside it. */
    const look = async (which: typeof on, x: number) => {
      const box = await which.boundingBox();
      if (!box) throw new Error("no switch");
      const pixel = async (x: number, y: number) => (await page.screenshot({ clip: { x, y, width: 2, height: 2 } })).toString("base64");
      const pngs = [await pixel(box.x + x, box.y + 14), await pixel(box.x + x, box.y - 6)];
      return page.evaluate(async (pngs) => {
        const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
        const [track, page] = await Promise.all(
          pngs.map(async (png) => {
            const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
            context.drawImage(image, 0, 0, 1, 1);
            return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
          }),
        );
        const light = (rgb: number[]) => {
          const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
        };
        const [a, b] = [light(track), light(page)];
        return { colour: Math.max(...track) - Math.min(...track), contrast: Math.max(a, b) / Math.min(a, b) };
      }, pngs);
    };
    for (const color of [null, "#a3243b", "#c2571a", "#a8841c", "#3f7d4e", "#1f7f86", "#2f62b5", "#6b4bb8", "#b0407f", "#ffe9ec", "#fffde0", "#ffffff"]) {
      await page.evaluate((c) => {
        document.documentElement.classList.toggle("tinted", !!c);
        document.documentElement.style.setProperty("--tint", c ?? "");
      }, color);
      const lit = await look(on, 12);
      expect(lit.colour, `on, ${color}`).toBeGreaterThan(70);
      expect(lit.contrast, `on, ${color}`).toBeGreaterThan(3);
      expect((await look(off, 34)).colour, `off, ${color}`).toBeLessThan(40);
    }
  });

for (const { name, label } of themes)
  test(`${label} is readable on any poster, its switches look on`, async ({ page, open }) => {
    for (const mode of ["light", "dark"] as const)
      for (const poster of ["#fff", "#000", "#ff0", "#00f"]) {
        await page.unrouteAll();
        await open("/title/movie-10", { image: plain(poster), settings: { theme: { name, mode, color: null } } });
        await expect(page.getByRole("heading", { name: "Where to watch" })).toBeVisible();
        await expect(page.locator("html")).toHaveClass(`palette ${mode}`);
        await page.addStyleTag({ content: "main, .dock, .sidebar, .chat-button { visibility: hidden }" });
        const clip = { x: 0, y: 0, width: 390, height: 800 };
        expect(await lowest(page, "--muted", ".detail", clip), `muted, ${mode}, ${poster}`).toBeGreaterThan(4.5);
        expect(await lowest(page, "--fg", ".detail", clip), `fg, ${mode}, ${poster}`).toBeGreaterThan(4.5);
        expect(await lowest(page, "--danger", "body", clip), `danger, ${mode}, ${poster}`).toBeGreaterThan(3);
      }
    await page.goto("/settings/ai/chat");
    const colour = (which: string) => page.getByRole("switch", { name: which }).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await colour("Show the chat button")).not.toBe(await colour("Also what I have already seen"));
  });

test("the moving background goes on when something on the page changes", async ({ page, open }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open("/title/tv-1");
  await expect(page.getByRole("heading", { name: "Episodes" })).toBeVisible();
  const blob = await page.locator(".blob").first().elementHandle();
  const time = () => page.evaluate((el) => Number(el?.getAnimations()[0]?.currentTime), blob);
  await page.waitForTimeout(400);
  const before = await time();
  await page.locator(".hero-rating .stars-input").click();
  await page.getByRole("button", { name: "Mark all as seen" }).click();
  await expect(page.getByText("4 of 6 seen")).toBeVisible();
  expect(await blob?.evaluate((el) => el.isConnected)).toBe(true);
  expect(await time()).toBeGreaterThan(before);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await blob?.evaluate((el) => el.getAnimations().length)).toBe(0);
});

test("back returns to the same place on the page", async ({ page, open }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open("/diary");
  const link = page.getByRole("link", { name: "Open Snow on Mars" }).nth(4);
  await link.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300); // scrollend
  const before = await page.evaluate(() => scrollY);
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "Snow on Mars" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Diary", level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
});
