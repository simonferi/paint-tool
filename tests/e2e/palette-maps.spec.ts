import {
  chooseOption,
  createProject,
  expect,
  fourColourPng,
  makePalette,
  openStep,
  projectButton,
  stepPanel,
  switchProject,
  test,
  uploadImage,
} from "./fixtures";
import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** The map canvas of the viewer, as the PNG the browser would export. */
async function viewerPng(page: Page): Promise<Buffer> {
  const base64 = await page.locator("[data-ui=map-viewer] canvas").evaluate(
    (canvas) => (canvas as HTMLCanvasElement).toDataURL("image/png").split(",")[1] ?? "",
  );
  return Buffer.from(base64, "base64");
}

test.beforeEach(async ({ page }) => {
  page.on("dialog", async (dialog) => {
    await dialog.accept();
  });
  await page.goto("/");
});

test("extracts a local palette, shows one map at a time, and downloads the map on screen", async ({
  page,
}, testInfo) => {
  await createProject(page, "Paletta térkép");
  await uploadImage(page, 0, "szintabla.png", await fourColourPng(page));
  await makePalette(page, 4);

  const palette = stepPanel(page, "palette");
  const swatches = palette.locator("[data-ui=swatch-list] button");
  const caption = palette.locator("[data-ui=map-caption]");
  const numbered = palette.getByRole("button", { name: /^Számozott palettatérkép/ }).first();

  await test.step("the numbered map is shown first and no color is selected", async () => {
    await expect(palette.locator("canvas")).toHaveCount(1);
    await expect(palette.getByRole("img", { name: /Számozott palettatérkép/ })).toBeVisible();
    await expect(caption).toHaveText("Számozott palettatérkép");
    await expect(swatches).toHaveCount(5);
    await expect(swatches.first()).toHaveAttribute("aria-pressed", "true");
    await expect(palette.locator('[data-ui=swatch-list] button[aria-pressed="true"]')).toHaveCount(1);
    for (const index of [1, 2, 3, 4]) {
      await expect(swatches.nth(index)).toContainText(new RegExp(`^${index} · #[0-9A-F]{6}25%`));
    }
  });

  await test.step("selecting a color replaces the map and the caption", async () => {
    await swatches.nth(1).click();
    await expect(swatches.nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(swatches.first()).toHaveAttribute("aria-pressed", "false");
    await expect(caption).toHaveText(/^1\. szín · #[0-9A-F]{6} · területarány: 25%$/);
    await expect(palette.getByRole("img", { name: "1. szín területtérképe a kompozíciós segédvonalakkal" }))
      .toBeVisible();
    await expect(palette.locator("canvas")).toHaveCount(1);
    await numbered.click();
    await expect(caption).toHaveText("Számozott palettatérkép");
    await expect(palette.getByRole("img", { name: /Számozott palettatérkép/ })).toBeVisible();
  });

  await test.step("a color is selected with the keyboard alone", async () => {
    await swatches.nth(2).focus();
    await page.keyboard.press("Tab");
    await expect(swatches.nth(3)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(palette.getByRole("button", { name: /^3 · #/, pressed: true })).toBeVisible();
    await expect(caption).toHaveText(/^3\. szín · /);
    const ring = await swatches.nth(3).evaluate((element) => {
      const style = getComputedStyle(element);
      return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
    });
    expect(ring.style).toBe("solid");
    expect(ring.width).toBeGreaterThanOrEqual(2);
    await page.keyboard.press("Space");
    await expect(swatches.nth(3)).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("the contour switch redraws the map on screen and is saved", async () => {
    const before = await viewerPng(page);
    await page.getByRole("switch", { name: "Kontúrok megjelenítése" }).uncheck();
    await expect.poll(async () => (await viewerPng(page)).equals(before)).toBe(false);
    await expect(palette.getByRole("status").filter({ hasText: "Minden projektbeállítás automatikusan elmentve." }))
      .toBeVisible();
  });

  await page.reload();
  await expect(palette.getByText("Mentett paletta betöltve: 4 szín.")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Kontúrok megjelenítése" })).not.toBeChecked();
  await expect(page.getByLabel("Palettaszínek száma")).toHaveValue("4");
  await expect(caption).toHaveText("Számozott palettatérkép");

  await test.step("the export downloads the numbered map", async () => {
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Számozott palettatérkép letöltése PNG-fájlként" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("szamozott-szinpaletta.png");
    const path = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(path);
    const png = await readFile(path);
    expect(png.subarray(0, 8)).toEqual(pngSignature);
    expect(png.readUInt32BE(16)).toBe(16);
    expect(png.readUInt32BE(20)).toBe(16);
    expect(png.equals(await viewerPng(page))).toBe(true);
  });

  await test.step("the export downloads the color map that is on screen", async () => {
    await swatches.nth(1).click();
    await expect(caption).toHaveText(/^1\. szín · /);
    const numberedPng = await readFile(testInfo.outputPath("szamozott-szinpaletta.png"));
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "1. szín területtérképének letöltése PNG-fájlként" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^palettaszin-01-[0-9A-F]{6}\.png$/);
    const path = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(path);
    const png = await readFile(path);
    expect(png.subarray(0, 8)).toEqual(pngSignature);
    expect(png.readUInt32BE(16)).toBe(16);
    expect(png.readUInt32BE(20)).toBe(16);
    expect(png.equals(await viewerPng(page))).toBe(true);
    expect(png.equals(numberedPng)).toBe(false);
  });

  await test.step("a failed export is explained and the map stays", async () => {
    await page.evaluate(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function toBlob(callback) {
        HTMLCanvasElement.prototype.toBlob = original;
        callback(null);
      };
    });
    await page.getByRole("button", { name: "1. szín területtérképének letöltése PNG-fájlként" }).click();
    await expect(palette.locator("[data-ui=step-status]").getByRole("alert"))
      .toHaveText("A böngésző nem tudta PNG-ként elkészíteni a térképet.");
    await expect(palette.getByRole("img", { name: /1\. szín területtérképe/ })).toBeVisible();
  });

  await test.step("a regenerated palette returns to the numbered map", async () => {
    await page.getByRole("button", { name: "Paletta készítése" }).click();
    await expect(palette.getByText("A paletta elkészült: 4 szín.")).toBeVisible();
    await expect(caption).toHaveText("Számozott palettatérkép");
    await expect(swatches.first()).toHaveAttribute("aria-pressed", "true");
  });

  await createProject(page, "Másik projekt");
  await openStep(page, "palette");
  await expect(palette.getByText("Tölts fel egy referencia- vagy készülő képet a paletta elkészítéséhez."))
    .toBeVisible();
  await expect(palette.locator("canvas")).toHaveCount(0);
  await switchProject(page, "Paletta térkép");
  await expect(palette.getByText("Mentett paletta betöltve: 4 szín.")).toBeVisible();
  await expect(palette.getByRole("img", { name: /Számozott palettatérkép/ })).toBeVisible();

  await page.reload();
  await switchProject(page, "Paletta térkép");
  await expect(palette.getByText("Mentett paletta betöltve: 4 szín.")).toBeVisible();
  await expect(palette.getByRole("img", { name: /Számozott palettatérkép/ })).toBeVisible();
  await expect(swatches).toHaveCount(5);

  await page.evaluate(async () => {
    const request = indexedDB.open("vonal-es-tonus");
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("fallbackBlobs", "readwrite");
      transaction.objectStore("fallbackBlobs").clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  });
  await page.getByRole("button", { name: "Paletta készítése" }).click();
  await expect(palette.getByRole("alert")).toHaveText(
    "A kiválasztott kép nem érhető el a helyi projektmappában vagy tárban.",
  );
  await expect(page.locator('[data-ui=step-navigation] a[href="#palette"]')).toContainText("Figyelmet igényel");
});

test("extracts the palette only from the selected active crop area", async ({ page }, testInfo) => {
  await createProject(page, "Aktív terület");
  await uploadImage(page, 0, "aktiv-terulet.png", await fourColourPng(page));

  await openStep(page, "composition");
  await page.getByLabel("Képarány-keret").selectOption("1:1");
  await chooseOption(page, "Keret művelete", "Referencia vágása");
  await stepPanel(page, "composition").locator("summary").filter({ hasText: "Keret finomhangolása" }).click();
  await page.getByRole("slider", { name: "Keret mérete" }).fill("0.25");
  await page.getByRole("slider", { name: "Vízszintes pozíció" }).fill("1");
  await page.getByRole("slider", { name: "Függőleges pozíció" }).fill("1");

  await openStep(page, "palette");
  await page.getByLabel("Palettaszínek száma").selectOption("4");
  await page.getByRole("button", { name: "Paletta készítése" }).click();
  await expect(stepPanel(page, "palette").getByText("A paletta elkészült: 1 szín.")).toBeVisible();
  await expect(page.locator("[data-ui=swatch-list]").getByText(/1 · #[0-9A-F]{6}/)).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Számozott palettatérkép letöltése PNG-fájlként" }).click();
  const download = await downloadPromise;
  const path = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(path);
  const png = await readFile(path);
  expect(png.readUInt32BE(16)).toBe(4);
  expect(png.readUInt32BE(20)).toBe(4);
});

test("maps keep being saved to a connected folder whichever map is on screen", async ({ page }) => {
  // The origin's private file system stands in for the folder the user would pick.
  await page.addInitScript(() => {
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: async () => {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle("projektmappa", { create: true });
      },
    });
  });
  await page.reload();
  await createProject(page, "Mappába mentés");
  await projectButton(page).click();
  await page.getByRole("button", { name: "Projektmappa csatolása" }).click();
  await expect(page.locator("[data-ui=storage-state]")).toContainText("Projektmappa");
  // The confirmation stays with the project switcher: in it while it is open, beside its button afterwards.
  const connected = "A projektmappa csatolva, a szabványos könyvtárstruktúra elkészült.";
  await expect(page.getByRole("dialog", { name: "Projektek" }).getByText(connected)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-ui=project-notice]")).toHaveText(connected);
  await expect(page.locator("main").getByText(connected)).toHaveCount(0);

  await uploadImage(page, 0, "mappa.png", await fourColourPng(page));
  await makePalette(page, 4);
  const palette = stepPanel(page, "palette");
  const saved = palette.getByText("A számozott és színenkénti PNG-k a generated/palettes mappába kerültek (5 fájl).");
  await expect(saved).toBeVisible();

  // While the maps are being written again a file may be missing for a moment; that reads as no files.
  const savedFiles = () => page.evaluate(async () => {
    try {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle("projektmappa");
      const generated = await folder.getDirectoryHandle("generated");
      const palettes = await generated.getDirectoryHandle("palettes");
      const files: Array<{ name: string; modified: number }> = [];
      for await (const [name, handle] of palettes as unknown as AsyncIterable<[string, FileSystemFileHandle]>) {
        files.push({ name, modified: (await handle.getFile()).lastModified });
      }
      return files.sort((first, second) => first.name.localeCompare(second.name));
    } catch {
      return [];
    }
  });
  await expect.poll(async () => (await savedFiles()).length).toBe(5);
  const first = await savedFiles();

  await palette.locator("[data-ui=swatch-list] button").nth(2).click();
  await expect(palette.locator("[data-ui=map-caption]")).toHaveText(/^2\. szín · /);
  await page.getByRole("switch", { name: "Kontúrok megjelenítése" }).uncheck();
  await expect.poll(async () => {
    const files = await savedFiles();
    return files.length === 5 && files.every((file, index) => file.modified > (first[index]?.modified ?? 0));
  }).toBe(true);
  await expect(saved).toBeVisible();
  await expect(palette.locator("canvas")).toHaveCount(1);
});
