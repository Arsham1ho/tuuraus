import { expect, test } from "@playwright/test";

// Runs against the real API handlers on an in-memory Postgres (TUURAUS_API=memory).

test("changes are saved on the server and survive a fresh browser", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator(".sync.ok")).toBeAttached();
  await page.getByRole("tab", { name: "Käsin" }).click();
  await page.getByRole("button", { name: /Merkitse sairaaksi: Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Käy läpi yksitellen" }).click();
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).click();
  await expect(page.getByText("Käynti 2/3")).toBeVisible();
  await expect(page.locator(".sync.ok")).toBeAttached();

  // Same session id, empty local storage otherwise: everything must come from the server.
  const sid = await page.evaluate(() => localStorage.getItem("tuuraus-session"));
  await page.evaluate((id) => { localStorage.clear(); localStorage.setItem("tuuraus-session", id!); localStorage.setItem("tuuraus-intro", "seen"); }, sid);
  await page.reload();
  await expect(page.getByText("Käynti 2/3")).toBeVisible();
  await expect(page.getByTitle("2 käyntiä ilman siivoojaa")).toBeVisible();

  // Another visitor gets their own sandbox.
  const other = await context.browser()!.newPage();
  await other.addInitScript(() => localStorage.setItem("tuuraus-intro", "seen"));
  await other.goto(page.url());
  await expect(other.getByRole("heading", { name: "Kuka on poissa?" })).toBeVisible();
  await other.close();
});

test("messages are sent by the server, with retries", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Käsin" }).click();
  await page.getByRole("button", { name: /Merkitse sairaaksi: Mikko Korhonen/ }).click();
  await page.getByRole("button", { name: "Käy läpi yksitellen" }).click();
  await page.getByRole("button", { name: "Valitse tuuraajaksi" }).click();
  await page.getByRole("button", { name: /^Vaihe 4/ }).click();
  await page.locator(".conn-test summary").click();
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
  await page.getByRole("tab", { name: "Käsin" }).click();
  await page.getByRole("button", { name: /Merkitse sairaaksi: Mikko Korhonen/ }).click();
  await expect(page.locator(".sync.ok")).toBeAttached({ timeout: 10000 });
  await expect(page.getByRole("heading", { name: "3 käyntiä tarvitsee ratkaisun" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "3 käyntiä tarvitsee ratkaisun" })).toBeVisible();
});

test("the server runs the autopilot and the customer answers through the link without a session", async ({ page, browser, request }) => {
  await page.goto("/");
  await expect(page.locator(".sync.ok")).toBeAttached();
  await page.getByRole("button", { name: "Vastaanota viesti" }).click();
  await expect(page.getByRole("heading", { name: "Autopilotti hoiti 2/3 käyntiä" })).toBeVisible();
  await page.getByRole("button", { name: /^Vaihe 4/ }).click();
  const href = await page.locator(".msg").filter({ hasText: "Rantanen" }).locator(".msg-link a").getAttribute("href");
  expect(href).toMatch(/^\/v\/[\w-]{20,}$/);

  // A different browser: no planner session at all.
  const stranger = await browser.newContext();
  const customer = await stranger.newPage();
  await customer.goto(new URL(href!, page.url()).toString());
  await customer.getByRole("button", { name: "Ei sovi" }).click();
  await expect(customer.getByText("Kiitos tiedosta.")).toBeVisible();
  await stranger.close();

  // A second answer is refused, and the planner sees the first one without reloading.
  const again = await request.post("/api/link", { data: { token: href!.slice(3), accepted: true } });
  expect(again.status()).toBe(409);
  await expect(page.locator(".msg-link .chip").first()).toHaveText("Ei sovi", { timeout: 10000 });

  await page.getByRole("tab", { name: "Integraatiot" }).click();
  await expect(page.locator(".ev").filter({ hasText: "visit.opened" }).first()).toContainText("toimitettu");
});
