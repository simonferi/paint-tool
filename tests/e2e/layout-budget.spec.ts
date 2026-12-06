import type { Locator, Page } from "@playwright/test";
import { expect, fillLargeWorkspace, forEachView, openStep, stepPanel, test, tokenColour } from "./fixtures";

const viewport = { width: 1440, height: 900 };

/** Checks that each element is entirely on screen, without scrolling. */
async function expectOnScreen(elements: Array<[string, Locator]>): Promise<void> {
  for (const [name, element] of elements) {
    await expect(element, name).toBeInViewport({ ratio: 1 });
  }
}

/**
 * How far the open step reaches below the sheet's visible area, not counting
 * the row of previous and next actions that closes every step.
 */
async function overflowBelowTheFold(page: Page): Promise<number> {
  return page.evaluate(() => {
    const sheet = document.querySelector("main");
    const panel = [...document.querySelectorAll("[data-ui=step-panel]")]
      .find((element) => element.getClientRects().length > 0);
    const actions = panel?.querySelector(":scope > nav");
    if (!sheet || !panel || !actions) throw new Error("The open step is not on the page.");
    const content = [...panel.children].filter((child) => child !== actions);
    const bottom = Math.max(...content.map((child) => child.getBoundingClientRect().bottom));
    return Math.round(bottom - sheet.getBoundingClientRect().bottom);
  });
}

test.describe("a filled project at 1440 × 900", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await fillLargeWorkspace(page, "Egy képernyő");
  });

  test("Images, Composition, Tone and Palette and maps each fit on one screen", async ({ page }) => {
    for (const step of ["images", "composition", "tone", "palette"] as const) {
      await openStep(page, step);
      await expect(page.locator(`#step-heading-${step}`)).toBeInViewport({ ratio: 1 });
      expect(await overflowBelowTheFold(page), `${step} reaches below the screen`).toBeLessThanOrEqual(0);
      const scrolled = await page.locator("main").evaluate((sheet) => sheet.scrollHeight - sheet.clientHeight);
      const actions = await stepPanel(page, step).locator(":scope > nav").boundingBox();
      // What is left to scroll is the row of previous and next actions with the space around it.
      expect(scrolled, `${step} scrolls further than its closing row`).toBeLessThanOrEqual((actions?.height ?? 0) + 64);
    }
  });

  test("no step or view shows more than one filled accent button", async ({ page }) => {
    const accent = await tokenColour(page, "accent");
    const filled: string[] = [];
    await forEachView(page, async (view) => {
      await page.mouse.move(0, 0);
      const buttons = await page.locator("main").evaluate((sheet, colour) => [...sheet.querySelectorAll("button, a")]
        .filter((control) => control.getClientRects().length > 0)
        .filter((control) => getComputedStyle(control).backgroundColor === colour)
        .map((control) => control.textContent?.trim() ?? ""), accent);
      expect(buttons.length, `${view}: ${buttons.join(" | ")}`).toBeLessThanOrEqual(1);
      filled.push(...buttons);
    });
    expect(filled).toEqual(["Paletta készítése", "Festék hozzáadása"]);
  });

  test("Images shows both images with their file details", async ({ page }) => {
    const images = stepPanel(page, "images");
    await expectOnScreen([
      ["reference preview", images.getByRole("img", { name: "Referencia képének előnézete" })],
      ["artwork preview", images.getByRole("img", { name: "Készülő kép képének előnézete" })],
      ["reference details", images.locator("[data-ui=file-details]").nth(0)],
      ["artwork details", images.locator("[data-ui=file-details]").nth(1)],
      ["reference replace action", images.getByText("Kép cseréje").nth(0)],
      ["artwork replace action", images.getByText("Kép cseréje").nth(1)],
    ]);
    await expect(images.locator("[data-ui=file-details]").nth(0)).toContainText("480 × 320 px");
  });

  test("Composition shows both previews beside the essential controls", async ({ page }) => {
    await openStep(page, "composition");
    const composition = stepPanel(page, "composition");
    await expectOnScreen([
      ["reference preview", page.getByLabel("Referencia kompozíciós előnézete")],
      ["artwork preview", page.getByLabel("Készülő kép kompozíciós előnézete")],
      ["frame mode", composition.getByRole("radiogroup", { name: "Keret művelete" })],
      ["aspect", page.getByLabel("Képarány-keret")],
      ["width", composition.getByLabel("Tervezett szélesség (cm)")],
      ["height", composition.getByLabel("Tervezett magasság (cm)")],
      ["grid", page.getByLabel("Segédvonal-rács")],
      ["summary", composition.locator("[data-ui=composition-summary]")],
      ["fine-tuning", composition.locator("summary").filter({ hasText: "Keret finomhangolása" })],
    ]);
    const previews = await Promise.all([
      page.getByLabel("Referencia kompozíciós előnézete").boundingBox(),
      page.getByLabel("Készülő kép kompozíciós előnézete").boundingBox(),
      page.getByLabel("Segédvonal-rács").boundingBox(),
    ]);
    const [reference, artwork, grid] = previews;
    // Previews side by side, controls in a column to their right.
    expect(Math.abs((reference?.y ?? 0) - (artwork?.y ?? -99))).toBeLessThanOrEqual(1);
    expect(grid?.x ?? 0).toBeGreaterThan((artwork?.x ?? 0) + (artwork?.width ?? 0));

    await test.step("the frame is fine-tuned by keyboard, and the value is kept while the disclosure is closed", async () => {
      const disclosure = composition.locator("summary").filter({ hasText: "Keret finomhangolása" });
      const size = page.getByRole("slider", { name: "Keret mérete" });
      await expect(size).toBeHidden();
      await disclosure.focus();
      await page.keyboard.press("Enter");
      await expect(size).toBeVisible();
      await size.focus();
      const before = Number(await size.inputValue());
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowLeft");
      const changed = await size.inputValue();
      expect(Number(changed)).toBeLessThan(before);
      await disclosure.focus();
      await page.keyboard.press("Enter");
      await expect(size).toBeHidden();
      await page.keyboard.press("Enter");
      await expect(size).toBeVisible();
      await expect(size).toHaveValue(changed);
    });
  });

  test("Tone shows the chooser above two equal previews with their measurements", async ({ page }) => {
    await openStep(page, "tone");
    const tone = stepPanel(page, "tone");
    await expect(tone.locator("[data-ui=tone-metrics]")).toHaveCount(2);
    await expectOnScreen([
      ["source", tone.getByRole("radiogroup", { name: "Forráskép" })],
      ["variants", page.getByRole("button", { name: "Világos tónus" })],
      ["adjustments", tone.locator("summary").filter({ hasText: "Változat finomítása" })],
      ["original", tone.getByRole("img", { name: "Eredeti forráskép" })],
      ["variant", tone.locator("figure canvas")],
      ["original measurements", tone.locator("[data-ui=tone-metrics]").nth(0)],
      ["variant measurements", tone.locator("[data-ui=tone-metrics]").nth(1)],
    ]);
    const [original, variant] = await Promise.all([
      tone.locator("figure").nth(0).boundingBox(),
      tone.locator("figure").nth(1).boundingBox(),
    ]);
    expect(Math.abs((original?.width ?? 0) - (variant?.width ?? -99))).toBeLessThanOrEqual(1);
    expect(Math.abs((original?.y ?? 0) - (variant?.y ?? -99))).toBeLessThanOrEqual(1);

    await test.step("an adjustment is undone by the reset action", async () => {
      await tone.locator("summary").filter({ hasText: "Változat finomítása" }).click();
      const exposure = page.getByRole("slider", { name: "Expozíció" });
      const standard = await exposure.inputValue();
      await exposure.focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await expect(exposure).not.toHaveValue(standard);
      await page.getByRole("button", { name: "Alapértékek visszaállítása" }).click();
      await expect(exposure).toHaveValue(standard);
    });
  });

  test("Palette and maps shows every swatch beside the whole map", async ({ page }) => {
    await openStep(page, "palette");
    const palette = stepPanel(page, "palette");
    const swatches = palette.locator("[data-ui=swatch-list] [data-ui=option-row]");
    await expect(swatches).toHaveCount(7);
    const map = palette.locator("[data-ui=map-viewer] canvas");
    await expect(map).toHaveCount(1);
    await expectOnScreen([
      ["generate", palette.getByRole("button", { name: "Paletta készítése" })],
      ["caption", palette.locator("[data-ui=map-caption]")],
      ["contours", palette.getByRole("switch", { name: "Kontúrok megjelenítése" })],
      ["download", palette.getByRole("button", { name: "Számozott palettatérkép letöltése PNG-fájlként" })],
      ["map", map],
    ]);
    for (let index = 0; index < 7; index += 1) {
      await expect(swatches.nth(index), `swatch ${index}`).toBeInViewport({ ratio: 1 });
    }
    const [list, viewer, caption, download] = await Promise.all([
      palette.locator("[data-ui=swatch-list]").boundingBox(),
      map.boundingBox(),
      palette.locator("[data-ui=map-caption]").boundingBox(),
      palette.getByRole("button", { name: "Számozott palettatérkép letöltése PNG-fájlként" }).boundingBox(),
    ]);
    expect(viewer?.x ?? 0).toBeGreaterThan((list?.x ?? 0) + (list?.width ?? 0));
    // The caption and the map's actions share one row above the map.
    expect(Math.abs(((caption?.y ?? 0) + (caption?.height ?? 0) / 2) - ((download?.y ?? 0) + (download?.height ?? 0) / 2)))
      .toBeLessThan(24);

    await swatches.nth(6).click();
    await expect(map).toHaveCount(1);
    await expect(map).toBeInViewport({ ratio: 1 });
    await expect(swatches.nth(6)).toHaveAttribute("aria-pressed", "true");
  });
});
