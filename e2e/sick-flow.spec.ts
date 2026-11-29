import { expect, test } from "@playwright/test";

test("cleaner falls sick: substitute, late start and new time", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Kaikilla käynneillä on siivooja")).toBeVisible();

  await page.getByRole("button", { name: /Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await expect(page.getByText("3 käyntiä ilman siivoojaa")).toBeVisible();

  // Best substitute knows the home
  await page.getByRole("button", { name: /^Koivisto/ }).click();
  const top = page.locator(".cand").first();
  await expect(top).toContainText("Satu Rinne");
  await expect(top).toContainText("Tuntee kodin (3 käyntiä)");
  await top.getByRole("button", { name: "Valitse tuuraajaksi" }).click();

  // Only option starts 45 min late, so the customer must confirm
  await page.getByRole("button", { name: /^Rantanen/ }).click();
  await expect(page.locator(".cand").first()).toContainText("+45 min");
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).click();
  await expect(page.getByText("1 odottaa asiakkaan vahvistusta")).toBeVisible();

  // A manual pick that breaks a rule is refused
  await page.getByRole("button", { name: /^Lindholm/ }).click();
  await page.getByLabel("Valitse joku muu käsin").selectOption({ label: "Hanna Peltonen" });
  await page.getByRole("button", { name: "Tarkista ja valitse" }).click();
  await expect(page.getByRole("alert")).toContainText("Allergia: koira");

  // Nobody can come: propose a new time with the regular cleaner
  await expect(page.getByText("ei sopivaa tuuraajaa")).toBeVisible();
  await page.getByRole("button", { name: "Ehdota tätä aikaa" }).first().click();
  await expect(page.getByText("Kaikilla käynneillä on siivooja")).toBeVisible();

  // Three message drafts, newest first
  const msgs = page.locator(".msgs li");
  await expect(msgs).toHaveCount(3);
  await expect(msgs.first()).toContainText("ti 8.12. klo 15.00");
});

test("state survives a refresh and reset restores the sample data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await page.reload();
  await expect(page.getByText("3 käyntiä ilman siivoojaa")).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Palauta esimerkkidata" }).click();
  await expect(page.getByText("Kaikilla käynneillä on siivooja")).toBeVisible();
});

test("English switch translates the UI, reasons and messages", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByText("Every visit has a cleaner")).toBeVisible();
  await page.getByRole("button", { name: /Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Sick Mon 7 Dec", exact: true }).click();
  await page.getByRole("button", { name: /^Koivisto/ }).click();
  await expect(page.locator(".cand").first()).toContainText("Knows the home (3 visits)");
  await page.getByRole("button", { name: "Choose as substitute" }).first().click();
  await expect(page.locator(".msgs li").first()).toContainText("Your home will be cleaned by Satu");
  await page.reload();
  await expect(page.getByRole("button", { name: "EN", exact: true })).toHaveAttribute("aria-pressed", "true");
});
