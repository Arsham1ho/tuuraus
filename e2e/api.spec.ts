import { expect, test } from "@playwright/test";

// Runs against the real API handlers on an in-memory Postgres (TUURAUS_API=memory).

test("changes are saved on the server and survive a fresh browser", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator(".sync.ok")).toBeAttached();
  await page.getByRole("button", { name: /Merkitse sairaaksi: Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Käy läpi yksitellen" }).click();
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).click();
  await expect(page.getByText("Käynti 2/3")).toBeVisible();
  await expect(page.locator(".sync.ok")).toBeAttached();

  // Same session id, empty local storage otherwise: everything must come from the server.
  const sid = await page.evaluate(() => localStorage.getItem("tuuraus-session"));
  await page.evaluate((id) => { localStorage.clear(); localStorage.setItem("tuuraus-session", id!); }, sid);
  await page.reload();
  await expect(page.getByText("Käynti 2/3")).toBeVisible();
  await expect(page.getByTitle("2 käyntiä ilman siivoojaa")).toBeVisible();

  // Another visitor gets their own sandbox.
  const other = await context.browser()!.newPage();
  await other.goto(page.url());
  await expect(other.getByRole("heading", { name: "Kuka on poissa?" })).toBeVisible();
  await other.close();
});

test("messages are sent by the server, with retries", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Merkitse sairaaksi: Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Käy läpi yksitellen" }).click();
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).click();
  await page.getByRole("button", { name: /^Vaihe 4/ }).click();
  await page.locator("#conn").selectOption("flaky");
  await page.locator(".flow-msgs").getByRole("button", { name: /Lähetä viesti/ }).click();
  await expect(page.locator(".flow-msgs .msg").first()).toContainText("Lähetetty", { timeout: 15000 });
  await page.getByRole("button", { name: /^Vaihe 5/ }).click();
  await page.locator("summary", { hasText: "Tapahtumaloki" }).click();
  await expect(page.locator(".log").getByText(/toimitettu 3\. yrityksellä/)).toBeVisible();
});

test("a click made while the app is still connecting is not lost", async ({ page }) => {
  // Slow down only the first state load, like a cold server.
  let first = true;
  await page.route("**/api/state", async (route) => {
    if (first) { first = false; await new Promise((r) => setTimeout(r, 1500)); }
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Merkitse sairaaksi: Mikko Korhonen/ }).click();
  await expect(page.locator(".sync.ok")).toBeAttached({ timeout: 10000 });
  await expect(page.getByRole("heading", { name: "3 käyntiä tarvitsee ratkaisun" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "3 käyntiä tarvitsee ratkaisun" })).toBeVisible();
});
