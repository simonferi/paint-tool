import { createProject, expect, projectButton, stepPanel, switchProject, test } from "./fixtures";

test("projects are created and opened in the switcher of the top bar", async ({ page }) => {
  await page.goto("/");
  await expect(projectButton(page)).toHaveCount(0);
  await createProject(page, "Első projekt");
  const created = "A projekt létrejött. Csatolj projektmappát, vagy tölts fel képet a helyi fallback-tárolóba.";
  await expect(page.locator("[data-ui=project-notice]")).toHaveText(created);
  await expect(page.locator("[data-ui=top-bar]").locator("[data-ui=project-notice]")).toHaveCount(1);
  await expect(page.locator("main").getByText(created)).toHaveCount(0);

  const dialog = page.getByRole("dialog", { name: "Projektek" });
  await test.step("the switcher lists the projects with their storage", async () => {
    await projectButton(page).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await expect(dialog.getByRole("button", { name: /Első projekt/ })).toHaveAttribute("aria-current", "true");
    await expect(dialog.getByRole("button", { name: /Első projekt/ })).toContainText("Helyi fallback-tároló");
    await expect(dialog.locator("[data-ui=storage-state]")).toHaveText("Tárolás: IndexedDB fallback");
    await expect(dialog.getByRole("button", { name: "Projektmappa csatolása" })).toBeEnabled();
  });

  await test.step("a second project is created by name and becomes the open one", async () => {
    await dialog.getByRole("textbox", { name: "Projekt neve" }).fill("Második projekt");
    await dialog.getByRole("button", { name: "Projekt létrehozása" }).click();
    await expect(dialog).toBeHidden();
    await expect(projectButton(page)).toContainText("Második projekt");
    await expect(stepPanel(page, "images")).toBeVisible();
  });

  await test.step("the other project is opened from the list", async () => {
    await projectButton(page).click();
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await expect(dialog.getByRole("button", { name: /Második projekt/ })).toHaveAttribute("aria-current", "true");
    await dialog.getByRole("button", { name: /Első projekt/ }).click();
    await expect(dialog).toBeHidden();
    await expect(projectButton(page)).toContainText("Első projekt");
    await switchProject(page, "Második projekt");
    await expect(projectButton(page)).toContainText("Második projekt");
  });

  await test.step("Escape closes the switcher and returns focus to its button", async () => {
    await projectButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(projectButton(page)).toBeFocused();
    await expect(projectButton(page)).toContainText("Második projekt");

    await projectButton(page).click();
    await dialog.getByRole("button", { name: "Bezárás" }).click();
    await expect(dialog).toBeHidden();
    await expect(projectButton(page)).toBeFocused();
  });
});

test("a browser without folder access explains why a folder cannot be connected", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "showDirectoryPicker");
  });
  await page.goto("/");
  await createProject(page, "Mappa nélkül");
  await projectButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Projektek" });
  await expect(dialog.getByRole("button", { name: "Projektmappa csatolása" })).toBeDisabled();
  await expect(dialog.getByText(
    "Ebben a böngészőben nem érhető el a projektmappa API; a helyi fallback-tároló használható.",
  )).toBeVisible();
});
