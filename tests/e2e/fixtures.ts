import { test as base, expect, type Locator, type Page } from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      localStorage.setItem("paint-tool-language", "hu");
    });
    await use(page);
  },
});

/** The option of a segmented control: a radio inside the group with the given label. */
export function optionOf(page: Page, groupLabel: string, optionLabel: string | RegExp): Locator {
  return page
    .getByRole("radiogroup", { name: groupLabel, exact: true })
    .getByRole("radio", { name: optionLabel });
}

/** Chooses an option of a segmented control. */
export async function chooseOption(
  page: Page,
  groupLabel: string,
  optionLabel: string | RegExp,
): Promise<void> {
  await optionOf(page, groupLabel, optionLabel).check();
}

/** Creates a project from the rail's form and waits until it is the open one. */
export async function createProject(page: Page, name: string): Promise<void> {
  await page.getByRole("textbox", { name: "Projekt neve" }).fill(name);
  await page.getByRole("button", { name: "Projekt létrehozása" }).click();
  await expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
}

/** A small PNG with four flat colour fields, drawn in the page. */
export async function fourColourPng(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in the test browser.");
    [["#ec1c24", 0, 0], ["#1828ed", 8, 0], ["#1cbd35", 0, 8], ["#ead629", 8, 8]].forEach(([colour, x, y]) => {
      context.fillStyle = String(colour);
      context.fillRect(Number(x), Number(y), 8, 8);
    });
    return canvas.toDataURL("image/png").split(",")[1] ?? "";
  });
  return Buffer.from(base64, "base64");
}

/** Chooses an image through the drop zone of the reference (0) or the work in progress (1). */
export async function uploadImage(page: Page, slot: 0 | 1, name: string, png: Buffer): Promise<void> {
  await page.locator('#step-images input[type="file"]').nth(slot).setInputFiles({
    name,
    mimeType: "image/png",
    buffer: png,
  });
}

/** The value of a colour token of the active theme, in the form computed styles report it. */
export async function tokenColour(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const hex = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
    const value = Number.parseInt(hex.slice(1), 16);
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Token --${name} is not a six-digit colour: "${hex}"`);
    return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`;
  }, token);
}

/** Opens the page with a stored appearance choice, as a returning visitor would. */
export async function openWithAppearance(page: Page, appearance: "light" | "dark" | "system"): Promise<void> {
  await page.addInitScript((value) => {
    localStorage.setItem("paint-tool-theme", value);
  }, appearance);
  await page.goto("/");
}

export const themes = ["light", "dark"] as const;

/**
 * Brings a new project to the state where every section has content: two
 * images, a four-colour palette, an imported catalog set and one own paint.
 */
export async function fillWorkspace(page: Page, name: string): Promise<void> {
  page.on("dialog", (dialog) => void dialog.accept());
  await createProject(page, name);
  const png = await fourColourPng(page);
  await uploadImage(page, 0, "referencia.png", png);
  await expect(page.getByRole("heading", { name: "referencia.png" })).toBeVisible();
  await uploadImage(page, 1, "keszulo.png", png);
  await expect(page.getByRole("heading", { name: "keszulo.png" })).toBeVisible();
  await page.getByLabel("Palettaszínek száma").selectOption("4");
  await page.getByRole("button", { name: "Paletta készítése" }).click();
  await expect(page.getByText("A paletta elkészült: 4 szín.")).toBeVisible();
  await page.getByLabel("Festékkatalógus").selectOption("synthetic-demo");
  await page.getByRole("button", { name: "Katalógus festékeinek importálása" }).click();
  await expect(page.getByText(/1 festék importálva innen/)).toBeVisible();
  await page.getByRole("textbox", { name: "Gyártó" }).fill("Műhely");
  await page.getByLabel("Szín neve").fill("Kobaltkék");
  await page.getByRole("button", { name: "Festék hozzáadása" }).click();
  await expect(page.getByText("A festék bekerült a helyi készletbe.")).toBeVisible();
  await page.getByLabel("Teljes tervezett festékmennyiség").fill("120");
  await expect(page.getByRole("table").first()).toBeVisible();
  await page.mouse.move(0, 0);
}

export { expect };
