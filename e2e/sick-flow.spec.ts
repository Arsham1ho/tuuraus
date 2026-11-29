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

test("auto-fill covers what it can and the customer can confirm or decline", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await page.getByRole("button", { name: "Täytä automaattisesti" }).first().click();
  await expect(page.getByText("1 käynti ilman siivoojaa")).toBeVisible();
  await expect(page.locator(".msgs li")).toHaveCount(2);

  // Rantanen moved 45 min: the customer confirms
  await page.getByRole("button", { name: /^Rantanen/ }).click();
  await page.getByRole("button", { name: "Asiakas vahvisti" }).click();
  await expect(page.getByText("odottaa asiakkaan vahvistusta")).toHaveCount(0);

  // Lindholm gets a new time, the customer says no: the visit is open again
  await page.getByRole("button", { name: /^Lindholm/ }).click();
  await page.getByRole("button", { name: "Ehdota tätä aikaa" }).first().click();
  await page.getByRole("button", { name: "Seuraava arkipäivä" }).click();
  await page.getByRole("button", { name: /^Lindholm/ }).click();
  await page.getByRole("button", { name: "Asiakas ei hyväksy" }).click();
  await expect(page.getByText("1 käynti ilman siivoojaa")).toBeVisible();
});

test("scoring weights can be changed and reset", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await page.getByRole("button", { name: /^Koivisto/ }).click();
  await page.getByText("Miten pisteet lasketaan?").click();
  const top = page.locator(".cand").first();
  await expect(top).toContainText("100");
  await page.getByLabel(/Tuntee kodin/).fill("0");
  await expect(top).not.toContainText("100");
  await page.getByRole("button", { name: "Palauta oletuspainot" }).click();
  await expect(top).toContainText("100");
});
