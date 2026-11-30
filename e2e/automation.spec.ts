import { expect, test } from "@playwright/test";

test("autopilot: a sick text covers what it can, the ERP gets the events, the customer confirms by link", async ({ page, context }) => {
  await page.goto("/");
  // Step 1 starts with the incoming text; Mikko and the "sick today" text are preselected.
  await page.getByRole("button", { name: "Vastaanota viesti" }).click();
  await expect(page.getByRole("heading", { name: "Autopilotti hoiti 2/3 käyntiä" })).toBeVisible();
  await expect(page.locator(".toast")).toContainText("Autopilotti löysi tuuraajan 2/3 käynnille");

  // The one it could not fill needs a person.
  await page.getByRole("button", { name: "Ratkaise loput (1)" }).click();
  await page.getByRole("button", { name: "Ehdota tätä aikaa" }).first().click();

  // Every change went to the ERP.
  await page.getByRole("tab", { name: "Integraatiot" }).click();
  await expect(page.locator(".ev").filter({ hasText: "absence.created" })).toContainText("toimitettu");
  await expect(page.locator(".ev-pending")).toHaveCount(0);
  await expect(page.locator(".in-list")).toContainText("Sairas · 2/3 tuurattu");

  // The customer whose time moves gets a link and answers it in another tab.
  await page.getByRole("button", { name: /^Vaihe 4/ }).click();
  const link = page.locator(".msg-link a").first();
  const href = await link.getAttribute("href");
  expect(href).toMatch(/^\/v\/local-/);
  const customer = await context.newPage();
  await customer.goto(href!);
  await expect(customer.getByRole("heading", { name: /^Hei / })).toBeVisible();
  await customer.getByRole("button", { name: "Sopii" }).click();
  await expect(customer.getByText("Kiitos! Aika on vahvistettu.")).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("Kiitos! Aika on vahvistettu.")).toBeVisible();
  // The planner's tab updates by itself.
  await expect(page.locator(".msg-link .chip").first()).toHaveText("Sopii");
});

test("an unclear text changes nothing, and a down ERP keeps events until a retry", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Integraatiot" }).click();
  await page.locator(".int-bar").getByRole("tab", { name: "Poikki" }).click();

  await page.getByRole("button", { name: "Epäselvä" }).click();
  await page.getByRole("button", { name: "Vastaanota viesti" }).click();
  await expect(page.locator(".toast")).toContainText("ei ollut sairausilmoitus");
  await expect(page.getByRole("heading", { name: "Kuka on poissa?" })).toBeVisible();
  await expect(page.locator(".in-list")).toContainText("Ei tunnistettu");

  await page.getByRole("button", { name: "Sairas tänään" }).click();
  await page.getByRole("button", { name: "Vastaanota viesti" }).click();
  await expect(page.getByRole("button", { name: /Yritä uudelleen \(4\)/ })).toBeVisible({ timeout: 10000 });
  await expect(page.locator(".toast")).toContainText("ei saatu ERP:hen");
  await page.locator(".int-bar").getByRole("tab", { name: "Toimii" }).click();
  await page.getByRole("button", { name: /Yritä uudelleen/ }).click();
  await expect(page.locator(".ev-delivered")).toHaveCount(4, { timeout: 10000 });
});

test("an unknown link shows a clear message", async ({ page }) => {
  await page.goto("/v/local-nothing-here");
  await expect(page.getByText("Linkki ei ole voimassa.")).toBeVisible();
});

test("the customer moves a visit for illness at home, then rates a visit and a shortcoming books a fix visit", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Vastaanota viesti" }).click();
  await page.getByRole("button", { name: "Ratkaise loput (1)" }).click();
  await page.getByRole("button", { name: "Ehdota tätä aikaa" }).first().click();
  await page.getByRole("button", { name: /^Vaihe 4/ }).click();

  // Koivisto's message needs no answer, but the link lets the customer move the visit.
  const koivisto = page.locator(".msg").filter({ hasText: "Koivisto" });
  const customer = await context.newPage();
  await customer.goto((await koivisto.locator(".msg-link a").getAttribute("href"))!);
  await expect(customer.getByText("Sinun ei tarvitse tehdä mitään.")).toBeVisible();
  await customer.getByRole("button", { name: "Kotona on sairautta, siirrä käynti" }).click();
  await customer.getByRole("button", { name: "Siirrä käynti" }).click();
  await expect(customer.getByText("Kiitos ilmoituksesta. Siirsimme käynnin uuteen aikaan:")).toBeVisible();
  await customer.getByRole("button", { name: "Sopii" }).click();
  await expect(customer.getByText("Kiitos! Aika on vahvistettu.")).toBeVisible();
  await expect(page.locator(".msg-link .chip").filter({ hasText: "Kotona sairautta" })).toBeVisible();

  // Rantanen confirms; then the survey goes to every settled visit.
  await page.getByRole("button", { name: /^Vaihe 5/ }).click();
  await page.locator(".summary li").filter({ hasText: "Rantanen" }).getByRole("button", { name: "Asiakas vahvisti" }).click();
  await page.getByRole("button", { name: /Lähetä laatukysely/ }).click();
  const row = page.locator(".summary li").filter({ hasText: "Rantanen" });
  await expect(row.getByText("Kysely lähetetty")).toBeVisible();

  const survey = await context.newPage();
  await survey.goto((await row.locator(".survey-row a").getAttribute("href"))!);
  await expect(survey.getByRole("heading", { name: "Miten siivous onnistui?" })).toBeVisible();
  await expect(survey.getByRole("button", { name: "Lähetä palaute" })).toBeDisabled();
  await survey.getByRole("radio", { name: "3 / 5" }).click();
  await survey.getByRole("button", { name: "Kylpyhuone" }).click();
  await survey.getByRole("button", { name: "Lähetä palaute" }).click();
  await expect(survey.getByText("Kiitos palautteesta!")).toBeVisible();
  await expect(survey.getByText(/Varasimme korjauskäynnin/)).toBeVisible();

  await expect(row.getByText("Arvio 3/5")).toBeVisible();
  await expect(row.getByText(/Korjauskäynti/)).toBeVisible();
});
