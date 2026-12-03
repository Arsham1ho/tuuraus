import { expect, test } from "@playwright/test";

test("cleaner falls sick: substitute, late start and new time", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTitle("Kaikilla käynneillä on siivooja")).toBeVisible();

  await page.getByRole("button", { name: /^Mikko Korhonen Kamppi/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await expect(page.getByTitle("3 käyntiä ilman siivoojaa")).toBeVisible();

  // Best substitute knows the home
  await page.locator(".timeline").getByRole("button", { name: /^Koivisto/ }).click();
  const top = page.locator(".cand").first();
  await expect(top).toContainText("Satu Rinne");
  await expect(top).toContainText("Tuntee kodin · 3");
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).click();

  // Only option starts 45 min late, so the customer must confirm
  await page.locator(".timeline").getByRole("button", { name: /^Rantanen/ }).click();
  await expect(page.locator(".cand").first()).toContainText("+45 min");
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).click();
  await expect(page.getByTitle("1 odottaa asiakkaan vahvistusta")).toBeVisible();

  // A manual pick that breaks a rule is refused
  await page.locator(".timeline").getByRole("button", { name: /^Lindholm/ }).click();
  await page.locator("summary", { hasText: "Lisätiedot" }).click();
  await page.locator("#ov").selectOption({ label: "Hanna Peltonen" });
  await page.getByRole("button", { name: "Tarkista ja valitse" }).click();
  await expect(page.getByRole("alert")).toContainText("Allergia: koira");

  // Nobody can come: propose a new time with the regular cleaner
  await expect(page.getByText("ei sopivaa tuuraajaa")).toBeVisible();
  await page.getByRole("button", { name: "Ehdota tätä aikaa" }).first().click();
  await expect(page.getByTitle("Kaikilla käynneillä on siivooja")).toBeVisible();

  // Three message drafts, newest first
  await page.getByRole("button", { name: /^Vaihe 4/ }).click();
  const msgs = page.locator(".flow-msgs .msgs li");
  await expect(msgs).toHaveCount(3);
  await expect(msgs.first()).toContainText("ti 8.12. klo 15.00");
});

test("state survives a refresh and reset restores the sample data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Mikko Korhonen Kamppi/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await page.reload();
  await expect(page.getByTitle("3 käyntiä ilman siivoojaa")).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Asetukset" }).click();
  await page.getByRole("button", { name: "Palauta esimerkkidata" }).click();
  await expect(page.getByTitle("Kaikilla käynneillä on siivooja")).toBeVisible();
});

test("English switch translates the UI, reasons and messages", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Asetukset" }).click();
  await page.getByRole("tab", { name: "EN", exact: true }).click();
  await expect(page.getByTitle("Every visit has a cleaner")).toBeVisible();
  await page.getByRole("button", { name: /^Mikko Korhonen Kamppi/ }).click();
  await page.getByRole("button", { name: "Sick Mon 7 Dec", exact: true }).click();
  await page.locator(".timeline").getByRole("button", { name: /^Koivisto/ }).click();
  await expect(page.locator(".cand").first()).toContainText("Knows home · 3");
  await page.getByRole("button", { name: "Choose as substitute" }).first().click();
  await page.getByRole("button", { name: /^Step 4/ }).click();
  await expect(page.locator(".flow-msgs .msgs li").first()).toContainText("Your home will be cleaned by Satu");
  await page.reload();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("tab", { name: "EN", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("auto-fill covers what it can and the customer can confirm or decline", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Mikko Korhonen Kamppi/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await page.getByRole("button", { name: "Täytä automaattisesti" }).first().click();
  await expect(page.getByTitle("1 käynti ilman siivoojaa")).toBeVisible();

  // Rantanen moved 45 min: the customer confirms
  await page.locator(".timeline").getByRole("button", { name: /^Rantanen/ }).click();
  await page.getByRole("button", { name: "Asiakas vahvisti" }).click();
  await expect(page.getByTitle(/odottaa asiakkaan vahvistusta/)).toHaveCount(0);

  // Lindholm gets a new time, the customer says no: the visit is open again
  await page.locator(".timeline").getByRole("button", { name: /^Lindholm/ }).click();
  await page.getByRole("button", { name: "Ehdota tätä aikaa" }).first().click();
  await page.getByRole("button", { name: "Seuraava arkipäivä" }).click();
  await page.locator(".timeline").getByRole("button", { name: /^Lindholm/ }).click();
  await page.getByRole("button", { name: "Asiakas ei hyväksy" }).click();
  await expect(page.getByTitle("1 käynti ilman siivoojaa")).toBeVisible();
});

test("scoring weights can be changed and reset", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Mikko Korhonen Kamppi/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await page.locator(".timeline").getByRole("button", { name: /^Koivisto/ }).click();
  await page.locator("summary", { hasText: "Lisätiedot" }).click();
  const score = page.locator(".cand").first().locator(".score");
  const before = (await score.textContent())!;
  await page.getByRole("slider", { name: /Tuntee kodin/ }).fill("0");
  await expect(score).not.toHaveText(before);
  await page.getByRole("button", { name: "Palauta oletuspainot" }).click();
  await expect(score).toHaveText(before);
});

test("sending retries on a flaky line, the cost shows, and the day report downloads", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Mikko Korhonen Kamppi/ }).click();
  await page.getByRole("button", { name: "Sairas ma 7.12.", exact: true }).click();
  await page.locator(".timeline").getByRole("button", { name: /^Koivisto/ }).click();
  await expect(page.locator(".cand").first()).toContainText(/2,8 km · \d+ min\s*\d+,\d\d €/);
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).first().click();
  await page.getByRole("button", { name: /^Vaihe 4/ }).click();

  await page.locator(".conn-test summary").click();
  await page.locator("#conn").selectOption("flaky");
  const msg = page.locator(".flow-msgs .msgs li").first();
  await page.locator(".flow-msgs").getByRole("button", { name: /Lähetä viesti/ }).click();
  await expect(msg).toContainText("Uusi yritys 2/3");
  await expect(msg).toContainText("Lähetetty", { timeout: 10000 });
  await page.getByRole("button", { name: /^Vaihe 5/ }).click();
  await page.locator("summary", { hasText: "Tapahtumaloki" }).click();
  await expect(page.locator(".log").getByText(/toimitettu 3\. yrityksellä/)).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Päiväraportti (CSV)" }).click()]);
  expect(download.suggestedFilename()).toBe("tuuraus-2026-12-07.csv");
});

test("five-step flow from absence to summary, with preview and undo", async ({ page }) => {
  await page.goto("/");
  // 1 absence
  await page.getByRole("radio", { name: /Mikko Korhonen/ }).click();
  await page.getByRole("tab", { name: "Käsin" }).click();
  await page.getByRole("button", { name: /Merkitse sairaaksi: Mikko Korhonen/ }).click();
  // 2 visits
  await expect(page.getByRole("heading", { name: "3 käyntiä tarvitsee ratkaisun" })).toBeVisible();
  await page.getByRole("button", { name: "Käy läpi yksitellen" }).click();
  // 3 substitutes, one by one, with the preview in the timeline
  await expect(page.getByText("Käynti 1/3")).toBeVisible();
  await expect(page.locator(".tl-ghost")).toBeVisible();
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).first().click();
  await expect(page.getByText("Käynti 2/3")).toBeVisible();
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).first().click();
  await page.locator(".toast").getByRole("button", { name: "Kumoa" }).click();
  await expect(page.getByText("Käynti 2/3")).toBeVisible();
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).first().click();
  await expect(page.getByText("Käynti 3/3")).toBeVisible();
  await page.getByRole("button", { name: "Ehdota tätä aikaa" }).first().click();
  // solving the last visit moves straight on to 4 messages
  await expect(page.getByRole("heading", { name: "Kerro asiakkaille" })).toBeVisible();
  await page.locator(".flow-msgs").getByRole("button", { name: /Lähetä kaikki/ }).click();
  await expect(page.getByRole("heading", { name: "Kaikki viestit on lähetetty." })).toBeVisible({ timeout: 10000 });
  // 5 summary
  await page.locator(".flow-nav").getByRole("button", { name: "Jatka" }).click();
  await expect(page.getByRole("heading", { name: "Yhteenveto" })).toBeVisible();
  await expect(page.locator(".summary li")).toHaveCount(3);
  await page.getByRole("button", { name: "Käsittele uusi poissaolo" }).click();
  await expect(page.getByRole("heading", { name: "Kuka on poissa?" })).toBeVisible();
});

test("holiday for a week shows in the week view, and a day cell opens that day", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: /Kaisa Mattila/ }).click();
  await page.getByRole("tab", { name: "Käsin" }).click();
  await page.getByRole("tab", { name: "Loma" }).click();
  await page.getByRole("tab", { name: "Työviikko" }).click();
  await page.getByRole("button", { name: /Merkitse lomalle: Kaisa Mattila/ }).click();
  await expect(page.getByRole("heading", { name: /käyntiä tarvitsee ratkaisun/ })).toBeVisible();
  await page.getByRole("tab", { name: "Viikko", exact: true }).click();
  await expect(page.getByRole("button", { name: "Kaisa Mattila, ke 9.12., Lomalla" })).toBeVisible();
  await expect(page.locator(".week-kpis")).toContainText("5poissaoloa");
  await page.getByRole("button", { name: "Kaisa Mattila, ke 9.12., Lomalla" }).click();
  await expect(page.locator(".day")).toContainText("9. joulukuuta 2026");
  await expect(page.locator(".tl-row.absent")).toContainText("Lomalla");
});
