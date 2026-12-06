import {
  createProject,
  expect,
  imageSlot,
  openStep,
  stepPanel,
  switchProject,
  test,
  uploadImage,
} from "./fixtures";
import type { Locator, Page } from "@playwright/test";

async function readFallbackBlobSizes(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("vonal-es-tonus");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const values = await new Promise<Array<{ blob: Blob }>>((resolve, reject) => {
      const transaction = db.transaction("fallbackBlobs", "readonly");
      const request = transaction.objectStore("fallbackBlobs").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return values.map(({ blob }) => blob.size);
  });
}

/** A PNG of one flat colour, drawn in the page. */
async function flatPng(page: Page, width: number, height: number, colour: string): Promise<Buffer> {
  const base64 = await page.evaluate(({ w, h, fill }) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in the test browser.");
    context.fillStyle = fill;
    context.fillRect(0, 0, w, h);
    return canvas.toDataURL("image/png").split(",")[1] ?? "";
  }, { w: width, h: height, fill: colour });
  return Buffer.from(base64, "base64");
}

/** The measurements of the original image in the Tone step. */
function originalMetrics(page: Page): Locator {
  return stepPanel(page, "tone").locator("[data-ui=tone-metrics]").first();
}

test("stores a consented image analysis and restores it after reload", async ({ page }) => {
  page.on("dialog", async (dialog) => {
    await dialog.accept();
  });
  await page.goto("/");
  await createProject(page, "Elemzési projekt");
  const reference = imageSlot(page, 0);

  await uploadImage(page, 0, "reference.png", await flatPng(page, 4, 2, "#808080"));
  await expect(reference.getByText("A kép az IndexedDB helyi tárolójába került. A projektmappa nem lett használva."))
    .toBeVisible();
  await expect(page.getByText("A kép az IndexedDB helyi tárolójába került. A projektmappa nem lett használva."))
    .toHaveCount(1);
  await expect(reference.getByRole("img", { name: "Referencia képének előnézete" })).toBeVisible();
  await expect(reference.getByText("4 × 2 px · Képarány: 2:1 (2,00)")).toBeVisible();
  await expect(reference.locator("[data-ui=file-details]")).toContainText("IndexedDB");
  await expect(reference.getByRole("button", { name: "Kép cseréje" })).toBeVisible();

  await openStep(page, "composition");
  await expect(page.getByLabel("Referencia kompozíciós előnézete")).toBeVisible();
  await openStep(page, "tone");
  await expect(originalMetrics(page)).toContainText("Átlagos tónus: 50 / 100");
  await expect(originalMetrics(page).locator("[data-ui=tone-distribution] strong"))
    .toHaveText(["0", "0", "8", "0", "0"]);
  await expect(page.locator("#step-analysis")).toHaveCount(0);

  await openStep(page, "images");
  const replacement = await flatPng(page, 3, 2, "#fff");
  await uploadImage(page, 0, "replacement.png", replacement);
  await expect(reference.getByRole("img", { name: "Referencia képének előnézete" })).toBeVisible();
  await expect(reference.getByText("3 × 2 px · Képarány: 3:2 (1,50)")).toBeVisible();
  await expect(page.getByText("reference.png")).toHaveCount(0);
  await expect(page.locator("#panel-images [data-ui=file-details]")).toHaveCount(1);
  await expect.poll(() => readFallbackBlobSizes(page)).toEqual([replacement.byteLength]);
  await openStep(page, "tone");
  await expect(originalMetrics(page)).toContainText("Átlagos tónus: 100 / 100");

  await page.reload();

  await expect(page.locator("[data-ui=project-button]")).toContainText("Elemzési projekt");
  await expect(originalMetrics(page)).toContainText("Átlagos tónus: 100 / 100");
  await expect(originalMetrics(page).locator("[data-ui=tone-distribution] strong"))
    .toHaveText(["0", "0", "0", "0", "6"]);
  await openStep(page, "composition");
  await expect(page.getByLabel("Referencia kompozíciós előnézete")).toBeVisible();
  await openStep(page, "images");
  await expect(reference.locator("[data-ui=file-details]")).toContainText("replacement.png");
  await expect(reference.getByRole("img", { name: "Referencia képének előnézete" })).toBeVisible();
  await expect(reference.getByText("3 × 2 px · Képarány: 3:2 (1,50)")).toBeVisible();
  await expect(page.getByText("reference.png")).toHaveCount(0);
  await expect.poll(() => readFallbackBlobSizes(page)).toEqual([replacement.byteLength]);

  await createProject(page, "Másik projekt");
  await expect(page.locator("#panel-images [data-ui=file-details]")).toHaveCount(0);
  await switchProject(page, "Elemzési projekt");
  await expect(reference.getByRole("img", { name: "Referencia képének előnézete" })).toBeVisible();
  await expect(reference.getByText("3 × 2 px · Képarány: 3:2 (1,50)")).toBeVisible();
});

test("does not save a file when local fallback consent is declined", async ({ page }) => {
  page.on("dialog", async (dialog) => {
    await dialog.dismiss();
  });
  await page.goto("/");
  await createProject(page, "Engedélyezés nélkül");

  await imageSlot(page, 0).locator('input[type="file"]').setInputFiles({
    name: "private.png",
    mimeType: "image/png",
    buffer: await flatPng(page, 1, 1, "#fff"),
  });

  await expect(page.getByText("A képet nem mentettük el, mert a helyi IndexedDB-tároláshoz nem adtál engedélyt."))
    .toBeVisible();
  await expect(page.locator("#panel-images [data-ui=file-details]")).toHaveCount(0);
  await expect(page.locator("#panel-images img")).toHaveCount(0);

  await openStep(page, "tone");
  await expect(stepPanel(page, "tone").getByText("Tölts fel képet a tónusváltozatok összehasonlításához."))
    .toBeVisible();
  await stepPanel(page, "tone").getByRole("link", { name: /Képek/ }).click();
  await expect(stepPanel(page, "images")).toBeVisible();
});

test("shows the full portrait image in a ratio-preserving thumbnail", async ({ page }) => {
  page.on("dialog", async (dialog) => {
    await dialog.accept();
  });
  await page.goto("/");
  await createProject(page, "Álló miniatúra");
  await uploadImage(page, 0, "portrait.png", await flatPng(page, 300, 600, "#3498db"));

  const thumbnail = page.getByRole("img", { name: "Referencia képének előnézete" });
  await expect(thumbnail).toBeVisible();
  await expect(page.getByText("300 × 600 px · Képarány: 1:2 (0,50)")).toBeVisible();
  await expect(thumbnail).toHaveCSS("object-fit", "contain");
  await expect.poll(async () => {
    const bounds = await thumbnail.boundingBox();
    return bounds ? bounds.width / bounds.height : null;
  }).toBeCloseTo(0.5, 1);
});

test("compares the original with a worker-generated tone variant", async ({ page }) => {
  page.on("dialog", async (dialog) => {
    await dialog.accept();
  });
  await page.goto("/");
  await createProject(page, "Tónuslabor");

  const gradient = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 4;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in the test browser.");
    const fill = context.createLinearGradient(0, 0, 4, 4);
    fill.addColorStop(0, "#111");
    fill.addColorStop(1, "#eee");
    context.fillStyle = fill;
    context.fillRect(0, 0, 4, 4);
    return canvas.toDataURL("image/png").split(",")[1] ?? "";
  }), "base64");
  await uploadImage(page, 0, "tone-lab.png", gradient);

  await openStep(page, "tone");
  const tone = stepPanel(page, "tone");
  await expect(tone.getByRole("heading", { name: "Tónus", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Világos tónus" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Eredeti tónushisztogram")).toBeVisible();
  await expect(page.getByLabel("Változat tónushisztogramja")).toBeVisible();
  await expect(page.getByText("Kivágás: 0% fekete · 0% fehér").first()).toBeVisible();
  await expect(tone.locator("[data-ui=tone-metrics]")).toHaveCount(2);

  const exposure = page.getByRole("slider", { name: "Expozíció" });
  await expect(exposure).toBeHidden();
  await tone.locator("summary").filter({ hasText: "Változat finomítása" }).click();
  await expect(exposure).toHaveValue("0.18");
  await exposure.fill("0.5");
  await expect(exposure).toHaveValue("0.5");
  await page.getByRole("button", { name: "Alapértékek visszaállítása" }).click();
  await expect(exposure).toHaveValue("0.18");
  await expect(page.getByRole("button", { name: "Visszaállítás: Expozíció" })).toBeDisabled();
  await exposure.fill("0.4");
  await page.getByRole("button", { name: "Visszaállítás: Expozíció" }).click();
  await expect(exposure).toHaveValue("0.18");

  const originalBefore = await originalMetrics(page).textContent();
  await page.getByRole("button", { name: "Dramatikus" }).click();
  await expect(page.getByRole("button", { name: "Dramatikus" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("slider", { name: "Expozíció" })).toHaveValue("0");
  await expect(tone.locator("figcaption").filter({ hasText: "Dramatikus" })).toBeVisible();
  expect(await originalMetrics(page).textContent()).toBe(originalBefore);

  // The adjustments survive a visit to another step, and the disclosure keeps its values while closed.
  await exposure.fill("0.3");
  await tone.locator("summary").filter({ hasText: "Változat finomítása" }).click();
  await expect(exposure).toBeHidden();
  await openStep(page, "composition");
  await openStep(page, "tone");
  await expect(page.getByRole("button", { name: "Dramatikus" })).toHaveAttribute("aria-pressed", "true");
  await tone.locator("summary").filter({ hasText: "Változat finomítása" }).click();
  await expect(exposure).toHaveValue("0.3");
});
