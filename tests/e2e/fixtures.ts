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

export type StepName = "images" | "composition" | "tone" | "palette" | "paint";
export const stepNames: StepName[] = ["images", "composition", "tone", "palette", "paint"];

/** The panel of a workflow step; only the open step's panel is visible. */
export function stepPanel(page: Page, step: StepName): Locator {
  return page.locator(`#panel-${step}`);
}

/** Opens a workflow step through the step navigation. */
export async function openStep(page: Page, step: StepName): Promise<void> {
  await page.locator(`[data-ui=step-navigation] a[href="#${step}"]`).click();
  await expect(stepPanel(page, step)).toBeVisible();
}

/** Opens one of the Paint planning views: "Készlet", "Keverés" or "Mennyiségek". */
export async function openPaintView(page: Page, view: "Készlet" | "Keverés" | "Mennyiségek"): Promise<void> {
  await page.getByRole("tab", { name: view, exact: true }).click();
  await expect(page.getByRole("tab", { name: view, exact: true })).toHaveAttribute("aria-selected", "true");
}

/** The project button of the top bar; its text is the name of the open project. */
export function projectButton(page: Page): Locator {
  return page.locator("[data-ui=project-button]");
}

/**
 * Creates a project and waits until it is the open one: from the start view
 * when there is no project yet, from the project switcher otherwise.
 */
export async function createProject(page: Page, name: string): Promise<void> {
  const nameField = page.getByRole("textbox", { name: "Projekt neve" });
  await expect(projectButton(page).or(nameField).first()).toBeVisible();
  if (await projectButton(page).isVisible()) await projectButton(page).click();
  await nameField.fill(name);
  await page.getByRole("button", { name: "Projekt létrehozása" }).click();
  await expect(projectButton(page)).toContainText(name);
  await expect(stepPanel(page, "images")).toBeVisible();
}

/** Opens another project of this device through the project switcher. */
export async function switchProject(page: Page, name: string): Promise<void> {
  await projectButton(page).click();
  await page.getByRole("dialog", { name: "Projektek" }).getByRole("button", { name }).click();
  await expect(projectButton(page)).toContainText(name);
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

/** A 480 × 320 PNG with six flat colour fields, drawn in the page. */
export async function sixColourPng(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 320;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in the test browser.");
    ["#274060", "#c8553d", "#f2c14e", "#5b8e7d", "#e9e3d5", "#1b1b1e"].forEach((colour, index) => {
      context.fillStyle = colour;
      context.fillRect((index % 3) * 160, Math.floor(index / 3) * 160, 160, 160);
    });
    return canvas.toDataURL("image/png").split(",")[1] ?? "";
  });
  return Buffer.from(base64, "base64");
}

/** The slot of the reference (0) or of the work in progress (1) in the Images step. */
export function imageSlot(page: Page, slot: 0 | 1): Locator {
  return page.locator(`#panel-images [data-ui=image-slot][data-role=${slot === 0 ? "reference" : "artwork"}]`);
}

/** Chooses an image through the drop zone of a slot and waits until the slot shows the file. */
export async function uploadImage(page: Page, slot: 0 | 1, name: string, png: Buffer): Promise<void> {
  await imageSlot(page, slot).locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "image/png",
    buffer: png,
  });
  await expect(imageSlot(page, slot).locator("[data-ui=file-details]")).toContainText(name);
}

/** Generates a palette of the given size in the Palette and maps step, which it leaves open. */
export async function makePalette(page: Page, colours: 4 | 5 | 6 | 8 | 10): Promise<void> {
  await openStep(page, "palette");
  await page.getByLabel("Palettaszínek száma").selectOption(String(colours));
  await page.getByRole("button", { name: "Paletta készítése" }).click();
  await expect(stepPanel(page, "palette").getByText(/A paletta elkészült: \d+ szín\./)).toBeVisible();
}

/** The paint form, which opens as a dialog over the inventory. */
export function paintForm(page: Page): Locator {
  return page.locator("[data-ui=paint-form]");
}

/** Adds a paint with a display colour through the paint form; the Inventory view must be open. */
export async function addPaint(
  page: Page,
  paint: { manufacturer: string; name: string; code?: string; hex?: string },
): Promise<void> {
  await page.locator("[data-action=add-paint]").click();
  const form = paintForm(page);
  await form.getByLabel("Gyártó").fill(paint.manufacturer);
  await form.getByLabel("Szín neve").fill(paint.name);
  if (paint.code) await form.getByLabel("Pigment- vagy termékkód").fill(paint.code);
  if (paint.hex) await form.getByLabel("Festék digitális színmintája").fill(paint.hex);
  await form.getByRole("button", { name: "Festék hozzáadása" }).click();
  await expect(form).toBeHidden();
  await expect(page.locator("[data-ui=paint-row]").filter({ hasText: `${paint.manufacturer} · ${paint.name}` }))
    .toBeVisible();
}

/** Imports a bundled catalog through the import dialog; the Inventory view must be open. */
export async function importCatalog(page: Page, catalogId: string): Promise<void> {
  await page.getByRole("button", { name: "Importálás katalógusból" }).click();
  const dialog = page.getByRole("dialog", { name: "Importálás katalógusból" });
  await dialog.getByLabel("Festékkatalógus").selectOption(catalogId);
  await dialog.getByRole("button", { name: "Katalógus festékeinek importálása" }).click();
  await expect(dialog).toBeHidden();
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
 * Brings a new project to the state where every step has content: two
 * images, a four-colour palette, an imported catalog set, one own paint and a
 * planned amount. The Images step is open afterwards.
 */
export async function fillWorkspace(page: Page, name: string): Promise<void> {
  page.on("dialog", (dialog) => void dialog.accept());
  await createProject(page, name);
  const png = await fourColourPng(page);
  await uploadImage(page, 0, "referencia.png", png);
  await uploadImage(page, 1, "keszulo.png", png);
  await makePalette(page, 4);
  await openStep(page, "paint");
  await importCatalog(page, "synthetic-demo");
  await expect(stepPanel(page, "paint").getByText(/1 festék importálva innen/)).toBeVisible();
  await addPaint(page, { manufacturer: "Műhely", name: "Kobaltkék" });
  await openPaintView(page, "Mennyiségek");
  await page.getByLabel("Teljes tervezett festékmennyiség").fill("120");
  await expect(stepPanel(page, "paint").getByRole("table").first()).toBeVisible();
  await openPaintView(page, "Készlet");
  await openStep(page, "images");
  await page.mouse.move(0, 0);
}

/**
 * Brings a new project to a state with much content: two landscape images, a
 * six-colour palette, a catalog set of 36 paints, one own paint and a planned
 * amount. The Images step is open afterwards.
 */
export async function fillLargeWorkspace(page: Page, name: string): Promise<void> {
  page.on("dialog", (dialog) => void dialog.accept());
  await createProject(page, name);
  const png = await sixColourPng(page);
  await uploadImage(page, 0, "referencia.png", png);
  await uploadImage(page, 1, "keszulo.png", png);
  await makePalette(page, 6);
  await expect(stepPanel(page, "palette").locator("[data-ui=swatch-list] [data-ui=option-row]")).toHaveCount(7);
  await openStep(page, "paint");
  await importCatalog(page, "daler-rowney-graduate-oil-36x22ml-set");
  await expect(page.locator("[data-ui=paint-row]")).toHaveCount(36);
  await addPaint(page, { manufacturer: "Műhely", name: "Kobaltkék", hex: "#1F4FA3" });
  await openPaintView(page, "Mennyiségek");
  await page.getByLabel("Teljes tervezett festékmennyiség").fill("120");
  await expect(stepPanel(page, "paint").getByRole("table").first()).toBeVisible();
  await openPaintView(page, "Készlet");
  await openStep(page, "images");
  await page.mouse.move(0, 0);
}

/**
 * Runs a check in every step of a filled workspace, and in the Paint
 * planning step once for each of its views.
 */
export async function forEachView(page: Page, check: (view: string) => Promise<void>): Promise<void> {
  for (const step of stepNames) {
    await openStep(page, step);
    if (step !== "paint") {
      await check(step);
      continue;
    }
    for (const view of ["Készlet", "Keverés", "Mennyiségek"] as const) {
      await openPaintView(page, view);
      await check(`${step} · ${view}`);
    }
  }
}

export { expect };
