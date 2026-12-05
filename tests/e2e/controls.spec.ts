import type { Page } from "@playwright/test";
import {
  chooseOption,
  createProject,
  expect,
  fourColourPng,
  optionOf,
  test,
  tokenColour,
  uploadImage,
} from "./fixtures";

/** The labels of the accent-filled buttons inside a section, with the pointer away from all of them. */
async function accentFilledButtons(page: Page, section: string): Promise<string[]> {
  await page.mouse.move(0, 0);
  const accent = await tokenColour(page, "accent");
  let labels: string[] = [];
  // A button that was just left by the pointer needs a moment to return from its hover colour.
  await expect.poll(async () => {
    labels = await page.locator(`${section} button`).evaluateAll(
      (buttons, colour) => buttons
        .filter((button) => getComputedStyle(button).backgroundColor === colour)
        .map((button) => button.textContent?.trim() ?? ""),
      accent,
    );
    return labels.length;
  }).toBeGreaterThan(0);
  return labels;
}

/** Drops one file, built in the page, on the reference image's drop zone. */
async function dropFile(page: Page, name: string, type: string, base64: string): Promise<void> {
  const dataTransfer = await page.evaluateHandle(({ fileName, fileType, content }) => {
    const bytes = Uint8Array.from(atob(content), (character) => character.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], fileName, { type: fileType }));
    return transfer;
  }, { fileName: name, fileType: type, content: base64 });
  const zone = page.locator("#step-images [data-ui=dropzone]").first();
  await zone.dispatchEvent("dragover", { dataTransfer });
  await expect(zone).toHaveAttribute("data-dragging", "true");
  await zone.dispatchEvent("drop", { dataTransfer });
  await expect(zone).not.toHaveAttribute("data-dragging", "true");
}

test.beforeEach(async ({ page }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/");
});

test("an image dropped on the drop zone is uploaded", async ({ page }) => {
  await createProject(page, "Ejtett kép");
  await dropFile(page, "ejtett.png", "image/png", (await fourColourPng(page)).toString("base64"));
  await expect(page.getByRole("heading", { name: "ejtett.png" })).toBeVisible();
  await expect(page.getByText("Ez a fájl nem támogatott kép.")).toHaveCount(0);
});

test("a dropped file of another kind is refused with the accepted formats", async ({ page }) => {
  await createProject(page, "Ejtett szöveg");
  await dropFile(page, "jegyzet.txt", "text/plain", Buffer.from("nem kép").toString("base64"));
  await expect(page.getByRole("status").filter({ hasText: "Ez a fájl nem támogatott kép." })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Ez a fájl nem támogatott kép." })).toContainText("PNG");
  await expect(page.getByRole("heading", { name: "jegyzet.txt" })).toHaveCount(0);
  await expect(page.locator("#step-images img")).toHaveCount(0);
});

test("a view has one display title and no surface inside another", async ({ page }) => {
  await expect(page.locator('[data-type-role="display"]')).toHaveCount(1);
  await createProject(page, "Egy cím");
  await expect(page.locator('[data-type-role="display"]')).toHaveCount(1);
  await expect(page.locator('[data-type-role="display"]')).toHaveText("Egy cím");
  await expect(page.locator('[data-type-role="eyebrow"]')).toHaveCount(1);
  expect(await page.locator("[data-ui=surface]").count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator("[data-ui=surface] [data-ui=surface]")).toHaveCount(0);
});

test("the grid steppers change the guides in the preview", async ({ page }) => {
  await createProject(page, "Rács");
  await uploadImage(page, 0, "racs.png", await fourColourPng(page));
  await expect(page.getByRole("heading", { name: "racs.png" })).toBeVisible();
  await page.getByLabel("Segédvonal-rács").selectOption("custom");

  const columns = page.getByRole("spinbutton", { name: "Oszlopok száma", exact: true });
  const preview = page.locator("#step-composition canvas").first();
  const drawn = () => preview.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  await expect(preview).toBeVisible();
  const startColumns = Number(await columns.inputValue());
  const before = await drawn();

  await page.getByRole("button", { name: "Növelés: Oszlopok száma" }).click();
  await expect(columns).toHaveValue(String(startColumns + 1));
  await expect.poll(drawn).not.toBe(before);

  await page.getByRole("button", { name: "Csökkentés: Oszlopok száma" }).click();
  await expect(columns).toHaveValue(String(startColumns));
  await expect.poll(drawn).toBe(before);
});

test("generating the palette is the section's only accent-filled action", async ({ page }) => {
  await createProject(page, "Egy fő művelet");
  await uploadImage(page, 0, "muvelet.png", await fourColourPng(page));
  await expect(page.getByRole("heading", { name: "muvelet.png" })).toBeVisible();
  await page.getByLabel("Palettaszínek száma").selectOption("4");
  await page.getByRole("button", { name: "Paletta készítése" }).click();
  await expect(page.getByText("A paletta elkészült: 4 szín.")).toBeVisible();

  expect(await accentFilledButtons(page, "#step-palette")).toEqual(["Paletta készítése"]);
  expect(await page.locator("#step-palette button").count()).toBeGreaterThan(4);
});

test("malformed reflectance samples mark their field and explain why", async ({ page }) => {
  await createProject(page, "Hibás spektrum");
  await page.getByRole("textbox", { name: "Gyártó" }).fill("Műhely");
  await page.getByLabel("Szín neve").fill("Szürke");
  const samples = page.getByLabel("Reflexiós értékek (380–780 nm, 10 nm-es lépés)");
  await expect(samples).not.toHaveAttribute("aria-invalid", "true");
  await samples.fill("0.5, nem szám");
  await page.getByRole("button", { name: "Festék hozzáadása" }).click();

  await expect(samples).toHaveAttribute("aria-invalid", "true");
  const messageId = await samples.getAttribute("aria-describedby");
  expect(messageId).toBeTruthy();
  await expect(page.locator(`[id="${messageId}"]`)).toContainText("Pontosan 41");
  await expect(samples).toHaveCSS("border-top-color", await tokenColour(page, "danger"));
  await expect(page.getByText("A festék bekerült a helyi készletbe.")).toHaveCount(0);

  await samples.fill("");
  await expect(samples).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Festék hozzáadása" }).click();
  await expect(page.getByText("A festék bekerült a helyi készletbe.")).toBeVisible();
});

test("each paint has edit and delete buttons named after it", async ({ page }) => {
  await createProject(page, "Készlet");
  for (const name of ["Fekete", "Fehér"]) {
    await page.getByRole("textbox", { name: "Gyártó" }).fill("Műhely");
    await page.getByLabel("Szín neve").fill(name);
    await page.getByRole("button", { name: "Festék hozzáadása" }).click();
    await expect(page.getByRole("button", { name: `Törlés: ${name}` })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Szerkesztés: Fekete" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Törlés: Fehér" })).toHaveAttribute("data-variant", "destructive");
  await expect(page.getByRole("button", { name: "Törlés: Fehér" }))
    .toHaveCSS("color", await tokenColour(page, "danger"));

  expect(await accentFilledButtons(page, "#step-paint-planning")).toEqual(["Festék hozzáadása"]);

  await page.getByRole("button", { name: "Törlés: Fekete" }).click();
  await expect(page.getByRole("button", { name: "Törlés: Fekete" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Törlés: Fehér" })).toBeVisible();
});

test("the mixing method and the unit are restored as the selected options", async ({ page }) => {
  await createProject(page, "Mentett választás");
  await chooseOption(page, "Keverési modell", /Kubelka/);
  await chooseOption(page, "Mennyiség egysége", "milliliter (ml)");
  await expect(page.getByText("Minden projektbeállítás automatikusan elmentve.")).toBeVisible();
  // The choice is written to the local database shortly after it is made.
  await expect.poll(() => page.evaluate(() => new Promise<boolean>((resolve) => {
    const request = indexedDB.open("vonal-es-tonus");
    request.onerror = () => resolve(false);
    request.onsuccess = () => {
      const database = request.result;
      const names = [...database.objectStoreNames];
      const transaction = database.transaction(names);
      const stored: unknown[] = [];
      names.forEach((name) => {
        const all = transaction.objectStore(name).getAll();
        all.onsuccess = () => stored.push(all.result);
      });
      transaction.oncomplete = () => {
        database.close();
        const text = JSON.stringify(stored);
        resolve(text.includes("kubelka-munk") && text.includes('"unit":"ml"'));
      };
      transaction.onerror = () => resolve(false);
    };
  }))).toBe(true);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Mentett választás" })).toBeVisible();
  await expect(optionOf(page, "Keverési modell", /Kubelka/)).toBeChecked();
  await expect(optionOf(page, "Mennyiség egysége", "milliliter (ml)")).toBeChecked();
  await expect(optionOf(page, "Mennyiség egysége", "gramm (g)")).not.toBeChecked();
});
