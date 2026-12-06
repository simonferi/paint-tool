import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import {
  chooseOption,
  createProject,
  expect,
  fourColourPng,
  makePalette,
  openStep,
  openWithAppearance,
  optionOf,
  projectButton,
  switchProject,
  test,
  themes,
  tokenColour,
  uploadImage,
} from "./fixtures";

const root = (page: Page) => page.locator("html");

/** The colour of one pixel of a screenshot, as computed styles would report it. */
async function screenshotPixel(page: Page, x: number, y: number): Promise<string> {
  const png = (await page.screenshot()).toString("base64");
  return page.evaluate(async ({ source, left, top }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in the test browser.");
    context.drawImage(image, 0, 0);
    const [red, green, blue] = context.getImageData(left, top, 1, 1).data;
    return `rgb(${red}, ${green}, ${blue})`;
  }, { source: png, left: x, top: y });
}

/** The nearest painted background behind an element. */
async function backgroundBehind(page: Page, selector: string): Promise<string> {
  return page.locator(selector).first().evaluate((element) => {
    for (let current: Element | null = element; current; current = current.parentElement) {
      const colour = getComputedStyle(current).backgroundColor;
      if (colour !== "rgba(0, 0, 0, 0)" && colour !== "transparent") return colour;
    }
    return "none";
  });
}

function luminance(colour: string): number {
  const channels = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
    const value = Number(part) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

test.describe("appearance follows the device until the user chooses", () => {
  test("uses the device's colour scheme by default", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(root(page)).toHaveAttribute("data-theme", "dark");
    await expect(optionOf(page, "Megjelenés", "Rendszer")).toBeChecked();

    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await expect(root(page)).toHaveAttribute("data-theme", "light");
  });

  test("follows a change of the device's colour scheme while open", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(root(page)).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(root(page)).toHaveAttribute("data-theme", "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(root(page)).toHaveAttribute("data-theme", "light");
  });

  test("keeps Light when the device turns dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await chooseOption(page, "Megjelenés", "Világos");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(root(page)).toHaveAttribute("data-theme", "light");
    await expect(page.locator("main")).toHaveCSS("background-color", await tokenColour(page, "canvas"));
  });

  test("paints the stored dark theme first on a light device", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    // Without the application script only the inline first-paint script can have set the theme.
    const applicationScript = /\/src\/main\.tsx(\?.*)?$/;
    await page.route(applicationScript, (route) => route.abort());
    await openWithAppearance(page, "dark");
    await expect(root(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0d1312");
    await expect(page.locator("#root")).toBeEmpty();

    await page.unroute(applicationScript);
    await page.goto("/");
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("The test needs a viewport.");
    const pixel = await screenshotPixel(page, Math.round(viewport.width / 2), Math.round(viewport.height * 0.75));
    expect(pixel).toBe(await tokenColour(page, "canvas"));
    expect(luminance(pixel)).toBeLessThan(0.05);
  });
});

test.describe("appearance control", () => {
  test("is operated with the keyboard, applies at once and is remembered", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await createProject(page, "Első projekt");
    await createProject(page, "Második projekt");

    await optionOf(page, "Megjelenés", "Rendszer").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(optionOf(page, "Megjelenés", "Sötét")).toBeChecked();
    await expect(root(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("main")).toHaveCSS("background-color", await tokenColour(page, "canvas"));

    await page.keyboard.press("ArrowLeft");
    await expect(optionOf(page, "Megjelenés", "Világos")).toBeChecked();
    await expect(root(page)).toHaveAttribute("data-theme", "light");

    await page.keyboard.press("ArrowRight");
    await expect(optionOf(page, "Megjelenés", "Sötét")).toBeChecked();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("paint-tool-theme"))).toBe("dark");

    await page.reload();
    await expect(optionOf(page, "Megjelenés", "Sötét")).toBeChecked();
    await expect(root(page)).toHaveAttribute("data-theme", "dark");

    await switchProject(page, "Első projekt");
    await expect(projectButton(page)).toContainText("Első projekt");
    await expect(optionOf(page, "Megjelenés", "Sötét")).toBeChecked();
    await expect(root(page)).toHaveAttribute("data-theme", "dark");

    await chooseOption(page, "Megjelenés", "Rendszer");
    await expect(root(page)).toHaveAttribute("data-theme", "light");
  });
});

for (const theme of themes) {
  test.describe(`${theme} theme`, () => {
    test("frame and sheet take their colours from the tokens", async ({ page }) => {
      await openWithAppearance(page, theme);
      await createProject(page, "Keret és lap");
      for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        expect(await backgroundBehind(page, "[data-ui=top-bar]")).toBe(await tokenColour(page, "frame"));
        expect(await backgroundBehind(page, "[data-ui=step-navigation]")).toBe(await tokenColour(page, "frame"));
        expect(await backgroundBehind(page, "main")).toBe(await tokenColour(page, "canvas"));
      }
      expect(luminance(await tokenColour(page, "frame"))).toBeLessThan(luminance(await tokenColour(page, "canvas")));
    });

    test("a select opens a list in the theme's colours", async ({ page }) => {
      await openWithAppearance(page, theme);
      await createProject(page, "Lista");
      await openStep(page, "composition");
      const select = page.getByLabel("Segédvonal-rács");
      await expect(select).toHaveCSS("appearance", "base-select");
      await select.click();
      const chosen = select.locator("option:checked");
      await expect(chosen).toBeVisible();
      await expect(chosen).toHaveCSS("background-color", await tokenColour(page, "strong"));
      await expect(chosen).toHaveCSS("color", await tokenColour(page, "on-strong"));
      const other = select.locator("option:not(:checked)").first();
      await other.hover();
      await expect(other).toHaveCSS("background-color", await tokenColour(page, "sheet-sunken"));
      await page.keyboard.press("Escape");

      await select.selectOption("custom");
      await expect(select).toHaveValue("custom");
      await expect(page.getByRole("spinbutton", { name: "Oszlopok száma", exact: true })).toBeVisible();
    });

    test("the language list opened from the frame is readable", async ({ page }) => {
      await openWithAppearance(page, theme);
      const select = page.locator("#language-select");
      await select.click();
      const other = select.locator("option:not(:checked)").first();
      await expect(other).toBeVisible();
      const listBackground = await tokenColour(page, "raised");
      const text = await other.evaluate((option) => getComputedStyle(option).color);
      expect(text).toBe(await tokenColour(page, "sheet-ink"));
      expect(contrast(text, listBackground)).toBeGreaterThanOrEqual(4.5);
      const chosen = select.locator("option:checked");
      expect(contrast(
        await chosen.evaluate((option) => getComputedStyle(option).color),
        await chosen.evaluate((option) => getComputedStyle(option).backgroundColor),
      )).toBeGreaterThanOrEqual(4.5);
    });

    test("a slider has an 8 px track, a 22 px thumb and a fill that ends under the thumb", async ({ page }) => {
      await openWithAppearance(page, theme);
      await createProject(page, "Csúszka");
      await openStep(page, "composition");
      await page.locator("#panel-composition summary").filter({ hasText: "Keret finomhangolása" }).click();
      const slider = page.getByRole("slider", { name: "Vízszintes pozíció" });
      const track = slider.locator("xpath=..");
      const strong = await tokenColour(page, "strong");
      /** Measures the drawn slider: its styles, and the strong-coloured pixels of its fill and thumb. */
      async function measure() {
        const png = (await track.screenshot()).toString("base64");
        return track.evaluate(async (element, { source, fillColour }) => {
          const input = element.querySelector("input");
          if (!input) throw new Error("The slider has no range input.");
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas is unavailable in the test browser.");
          context.drawImage(image, 0, 0);
          const target = (fillColour.match(/\d+/g) ?? []).map(Number);
          // Edges that fall between two device pixels are drawn slightly blended.
          const isFill = (x: number, y: number) => {
            const pixel = context.getImageData(x, y, 1, 1).data;
            return target.every((channel, index) => Math.abs(channel - (pixel[index] ?? 0)) <= 8);
          };
          const fraction = (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min));
          const thumbCentre = Math.round(11 + (element.getBoundingClientRect().width - 22) * fraction);
          const middle = Math.floor(canvas.height / 2);
          let filledTo = 0;
          for (let x = 2; x < canvas.width && isFill(x, middle); x += 1) filledTo = x + 1;
          let thumbHeight = 0;
          for (let y = 0; y < canvas.height; y += 1) if (isFill(thumbCentre, y)) thumbHeight += 1;
          return {
            trackHeight: getComputedStyle(element, "::before").height,
            fillHeight: getComputedStyle(element, "::after").height,
            fillWidth: Number.parseFloat(getComputedStyle(element, "::after").width),
            trackWidth: canvas.width,
            fraction,
            thumbCentre,
            filledTo,
            thumbHeight,
          };
        }, { source: png, fillColour: strong });
      }

      const before = await measure();
      expect(before.trackHeight).toBe("8px");
      expect(before.fillHeight).toBe("8px");
      // The thumb is a 22 px disc: its right edge is 11 px past the fill's end, and it is 22 px tall at
      // its centre, of which the blended pixel at either edge is not counted.
      expect(before.thumbHeight).toBeGreaterThanOrEqual(20);
      expect(before.thumbHeight).toBeLessThanOrEqual(22);
      expect(Math.abs(before.filledTo - (before.thumbCentre + 11))).toBeLessThanOrEqual(2);
      expect(Math.abs(before.fillWidth - before.thumbCentre)).toBeLessThanOrEqual(1);

      await slider.focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await expect(slider).not.toHaveValue("0");
      // Measured without the focus ring, which would interrupt the row of fill pixels.
      await slider.blur();
      const after = await measure();
      expect(after.fraction).toBeGreaterThan(before.fraction);
      expect(after.fillWidth).toBeGreaterThan(before.fillWidth);
      expect(Math.abs(after.fillWidth - after.thumbCentre)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.filledTo - (after.thumbCentre + 11))).toBeLessThanOrEqual(2);
      expect(after.thumbHeight).toBeGreaterThanOrEqual(20);
      expect(after.thumbHeight).toBeLessThanOrEqual(22);

      await page.getByRole("button", { name: "Visszaállítás: Vízszintes pozíció" }).click();
      await expect(slider).toHaveValue("0");
    });
  });
}

test("exports and swatches do not change with the theme", async ({ page }, testInfo) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await openWithAppearance(page, "light");
  await createProject(page, "Tartalom");
  await uploadImage(page, 0, "tartalom.png", await fourColourPng(page));
  await makePalette(page, 4);

  const swatches = () => page.locator("#panel-palette [data-ui=swatch]")
    .evaluateAll((elements) => elements.map((element) => getComputedStyle(element).backgroundColor));
  async function downloadNumberedMap(name: string): Promise<Buffer> {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Számozott palettatérkép letöltése PNG-fájlként" }).click();
    const path = testInfo.outputPath(name);
    await (await download).saveAs(path);
    return readFile(path);
  }

  const lightSwatches = await swatches();
  const lightMap = await downloadNumberedMap("light.png");
  expect(lightSwatches.length).toBeGreaterThanOrEqual(4);

  await chooseOption(page, "Megjelenés", "Sötét");
  await expect(root(page)).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("img", { name: /Számozott palettatérkép/ })).toBeVisible();
  expect(await swatches()).toEqual(lightSwatches);
  const darkMap = await downloadNumberedMap("dark.png");
  expect(darkMap.equals(lightMap)).toBe(true);
});

test("the composition preview sits on the theme's neutral mount", async ({ page }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await openWithAppearance(page, "light");
  await createProject(page, "Paszpartu");
  await uploadImage(page, 0, "paszpartu.png", await fourColourPng(page));
  await openStep(page, "composition");

  const canvas = page.locator("#panel-composition canvas").first();
  await expect(canvas).toBeVisible();
  const pixels = () => canvas.evaluate((element) => {
    const preview = element as HTMLCanvasElement;
    const context = preview.getContext("2d");
    if (!context) throw new Error("The preview has no 2D context.");
    const read = (x: number, y: number) => {
      const [red, green, blue] = context.getImageData(Math.round(x), Math.round(y), 1, 1).data;
      return `rgb(${red}, ${green}, ${blue})`;
    };
    return {
      mount: read(3, preview.height / 2),
      image: read(preview.width / 2 - preview.height / 8, preview.height / 2 - preview.height / 8),
    };
  });

  // Everything outside the frame, the mount included, lies under the same fixed dimming overlay.
  async function dimmedMount(): Promise<number[]> {
    const matte = ((await tokenColour(page, "matte")).match(/\d+/g) ?? []).map(Number);
    return matte.map((channel, index) => Math.round(channel * 0.72 + ([22, 27, 24][index] ?? 0) * 0.28));
  }
  const channels = (colour: string) => (colour.match(/\d+/g) ?? []).map(Number);
  const near = (first: number[], second: number[]) => first.length === 3
    && first.every((channel, index) => Math.abs(channel - (second[index] ?? -99)) <= 2);

  await expect.poll(async () => near(channels((await pixels()).mount), await dimmedMount())).toBe(true);
  const light = await pixels();
  const [red = 0, green = 0, blue = 0] = channels(light.mount);
  expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThanOrEqual(3);

  await chooseOption(page, "Megjelenés", "Sötét");
  await expect(root(page)).toHaveAttribute("data-theme", "dark");
  await expect.poll(async () => near(channels((await pixels()).mount), await dimmedMount())).toBe(true);
  const dark = await pixels();
  expect(dark.mount).not.toBe(light.mount);
  expect(dark.image).toBe(light.image);
  await expect(page.locator("#panel-composition [data-ui=mount]").first())
    .toHaveCSS("background-color", await tokenColour(page, "matte"));
});

test("both typefaces are served by the application itself", async ({ page }) => {
  const fontRequests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "font") fontRequests.push(request.url());
  });
  await page.goto("/");
  await createProject(page, "Betűk");
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('600 40px "Fraunces Variable"', "Árvíztűrő tükörfúrógép"),
      document.fonts.load('400 15px "DM Sans Variable"', "Árvíztűrő tükörfúrógép"),
    ]);
    return {
      display: document.fonts.check('600 40px "Fraunces Variable"', "Árvíztűrő tükörfúrógép"),
      text: document.fonts.check('400 15px "DM Sans Variable"', "Árvíztűrő tükörfúrógép"),
      titleFamily: getComputedStyle(document.querySelector('[data-type-role="display"]') ?? document.body).fontFamily,
      wordmarkFamily: getComputedStyle(document.querySelector("[data-ui=top-bar] h1") ?? document.body).fontFamily,
      bodyFamily: getComputedStyle(document.body).fontFamily,
    };
  });
  expect(loaded.display).toBe(true);
  expect(loaded.text).toBe(true);
  expect(loaded.titleFamily).toContain("Fraunces Variable");
  expect(loaded.wordmarkFamily).toContain("Fraunces Variable");
  expect(loaded.bodyFamily).toContain("DM Sans Variable");
  expect(fontRequests.length).toBeGreaterThan(0);
  const origin = new URL(page.url()).origin;
  expect(fontRequests.filter((url) => new URL(url).origin !== origin)).toEqual([]);
});
