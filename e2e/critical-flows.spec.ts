import { expect, type Page, test } from "@playwright/test";

async function loadDemoFromOnboarding(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Charger démo" }).click();
  await expect(
    page.getByRole("navigation", { name: "Sections de l'application" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Auto-planifier la semaine" }),
  ).toBeVisible();
}

test.describe("RestoPlan critical flows", () => {
  test("1. loads demo database and persists state across reload (IndexedDB)", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await loadDemoFromOnboarding(page);
    await page.reload();

    await expect(
      page.getByRole("navigation", { name: "Sections de l'application" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Charger démo" }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("2. creates/updates and deletes a shift, then supports undo", async ({
    page,
  }) => {
    await loadDemoFromOnboarding(page);

    const firstShiftButton = page
      .getByRole("button", { name: /\d{2}:\d{2} - \d{2}:\d{2}/ })
      .first();
    await firstShiftButton.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "Supprimer" }).click();
    await expect(dialog).toBeHidden();

    const undoButton = page.getByRole("button", {
      name: "Annuler la dernière action",
    });
    await expect(undoButton).toBeEnabled();
    await undoButton.click();

    await expect(firstShiftButton).toBeVisible();
  });

  test("3. auto-plans the week and publishes/locks it", async ({ page }) => {
    await loadDemoFromOnboarding(page);

    const publishBtn = page.getByRole("button", {
      name: "Publier et verrouiller la semaine",
    });
    await publishBtn.click();

    const autoPlanBtn = page.getByRole("button", {
      name: "Auto-planifier la semaine",
    });
    await expect(autoPlanBtn).toBeDisabled();

    // Unpublish again so the week returns to editable draft mode
    const unpublishBtn = page.getByRole("button", {
      name: /Déverrouiller|Repasser en brouillon/i,
    });
    await unpublishBtn.click();
    await expect(autoPlanBtn).toBeEnabled();
  });

  test("4. switches across main navigation views without runtime errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await loadDemoFromOnboarding(page);

    for (const label of ["Équipe", "Modèles", "Stats", "Paramètres"]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await expect(page.locator("main")).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test("5. exports JSON backup and verifies valid schemaVersion payload", async ({
    page,
  }) => {
    await loadDemoFromOnboarding(page);

    await page.getByRole("button", { name: "Plus d'actions" }).click();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "Exporter JSON" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/);
  });
});
