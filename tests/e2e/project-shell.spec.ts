import {
  chooseOption,
  expect,
  openPaintView,
  openStep,
  optionOf,
  paintForm,
  projectButton,
  stepPanel,
  test,
} from "./fixtures";

test("creates a project, opens its first step and restores its settings after a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-ui=step-navigation]")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Projekt neve" }).fill("E2E projekt");
  await page.getByRole("button", { name: "Projekt létrehozása" }).click();

  await expect(projectButton(page)).toContainText("E2E projekt");
  await expect(stepPanel(page, "images").getByRole("heading", { name: "Képek", exact: true })).toBeVisible();
  await expect(page.locator("[data-ui=step-panel]:visible")).toHaveCount(1);

  await openStep(page, "composition");
  await page.getByLabel("Képarány-keret").selectOption("custom");
  await page.getByLabel("Tervezett szélesség (cm)").fill("30");
  await page.getByLabel("Tervezett magasság (cm)").fill("40");
  await expect(page.getByText("3 × 3 rács · oszlopköz: 10 cm · sorköz: 13,33 cm.")).toBeVisible();
  await page.getByLabel("Tervezett magasság (cm)").fill("24");
  await page.getByLabel("Segédvonal-rács").selectOption("custom");
  await page.getByRole("spinbutton", { name: "Oszlopok száma", exact: true }).fill("10");
  await page.getByRole("spinbutton", { name: "Sorok száma", exact: true }).fill("6");
  await expect(page.getByText(/oszlopköz: 3 cm/)).toBeVisible();
  await expect(page.getByText(/sorköz: 4 cm/)).toBeVisible();
  await expect(stepPanel(page, "composition").getByText("Minden projektbeállítás automatikusan elmentve."))
    .toBeVisible();
  await expect(page.getByRole("button", { name: "Beállítások mentése" })).toHaveCount(0);

  await openStep(page, "paint");
  await openPaintView(page, "Mennyiségek");
  await page.getByLabel("Teljes tervezett festékmennyiség").fill("120");
  await chooseOption(page, "Mennyiség egysége", "milliliter (ml)");
  await openPaintView(page, "Készlet");
  await page.getByRole("button", { name: "Festék hozzáadása" }).click();
  await paintForm(page).getByLabel("Gyártó").fill("Műhely");
  await paintForm(page).getByLabel("Szín neve").fill("Kobaltkék");
  await paintForm(page).getByRole("button", { name: "Mégse" }).click();
  await expect(paintForm(page)).toBeHidden();
  await expect(stepPanel(page, "paint").getByText("Minden projektbeállítás automatikusan elmentve."))
    .toBeVisible();

  await page.reload();
  await expect(stepPanel(page, "paint")).toBeVisible();
  await openPaintView(page, "Mennyiségek");
  await expect(page.getByLabel("Teljes tervezett festékmennyiség")).toHaveValue("120");
  await expect(optionOf(page, "Mennyiség egysége", "milliliter (ml)")).toBeChecked();
  await openPaintView(page, "Készlet");
  await page.getByRole("button", { name: "Festék hozzáadása" }).click();
  await expect(paintForm(page).getByLabel("Gyártó")).toHaveValue("Műhely");
  await expect(paintForm(page).getByLabel("Szín neve")).toHaveValue("Kobaltkék");
  await page.keyboard.press("Escape");

  await openStep(page, "composition");
  await expect(page.getByLabel("Képarány-keret")).toHaveValue("custom");
  await expect(page.getByLabel("Segédvonal-rács")).toHaveValue("custom");
  await expect(page.getByRole("spinbutton", { name: "Oszlopok száma", exact: true })).toHaveValue("10");
  await expect(page.getByRole("spinbutton", { name: "Sorok száma", exact: true })).toHaveValue("6");
  await expect(page.getByText(/oszlopköz: 3 cm/)).toBeVisible();
  await expect(page.getByText(/sorköz: 4 cm/)).toBeVisible();
});
