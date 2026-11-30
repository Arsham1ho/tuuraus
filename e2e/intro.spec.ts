import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("first visit shows the intro, the logo brings it back", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Siivooja sairastui yöllä/ })).toBeVisible();
  await expect(page.getByText("Tämä demo").first()).toBeVisible();
  await page.getByRole("button", { name: "Aloita aamu" }).first().click();
  await expect(page.getByRole("button", { name: "Vastaanota viesti" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Vastaanota viesti" })).toBeVisible();
  await page.getByRole("button", { name: "Tuuraus", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Siivooja sairastui yöllä/ })).toBeVisible();
});
