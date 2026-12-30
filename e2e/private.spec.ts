import { type BrowserContext, expect, type Page, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });
let context: BrowserContext, page: Page;
const errors: string[] = [];

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: "http://localhost:3124" });
  page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  // A pretend Face ID that always recognises you.
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
});
test.afterAll(async () => { expect(errors).toEqual([]); await context.close(); });

const box = () => page.getByLabel("New message");
const save = () => page.getByRole("button", { name: "Save", exact: true });

test("shows only a lock to strangers", async () => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Unlock with Face ID" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harian");
  for (const op of ["export", "bills"]) expect((await context.request.post("/api/store", { data: { op, args: {} }, headers: { origin: "http://localhost:3124" } })).status()).toBe(401);
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect(page.getByRole("alert").first()).toContainText(/./, { timeout: 15_000 });
});

test("refuses a wrong setup code and accepts the right one", async () => {
  await page.getByRole("button", { name: "Set up this device" }).click();
  await page.getByLabel("Setup code").fill("not it");
  await page.getByRole("button", { name: "Set up Face ID" }).click();
  await expect(page.getByRole("alert").first()).toContainText("setup code is wrong");
  await page.getByLabel("Setup code").fill("setup-code-only-for-tests");
  await page.getByRole("button", { name: "Set up Face ID" }).click();
  await expect(box()).toBeVisible();
  await expect(page.getByText("Nothing here yet")).toBeVisible();
});

test("saves to the database and keeps it", async () => {
  await box().fill("lunch 12.50, TNB 85 due 5 Jan");
  await save().click();
  await expect(page.getByRole("status").filter({ hasText: "Saved 2 items" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "RM12.50" })).toBeVisible();
  await page.getByRole("link", { name: "Bills" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "TNB" })).toContainText("RM85.00");
});

test("is honest when the signal drops, and never saves twice", async () => {
  // The save reaches the server, but the answer never comes back.
  const lose = () => page.route("**/api/store", async (route) => {
    if (route.request().postData()?.includes('"save_message"')) { await route.fetch(); await route.abort(); } else await route.continue();
  });
  await lose();
  await box().fill("kopi 3.21");
  await save().click();
  await expect(page.getByText("didn’t hear back")).toBeVisible();
  await page.unroute("**/api/store");
  await page.getByRole("button", { name: "Try again" }).last().click();
  await expect(box()).toHaveValue("");

  // Changing it first really changes it.
  await lose();
  await box().fill("teh 4.44");
  await save().click();
  await expect(page.getByText("didn’t hear back")).toBeVisible();
  await page.unroute("**/api/store");
  await page.getByRole("button", { name: "Change it first" }).click();
  await box().fill("teh tarik 9.99");
  await save().click();
  await expect(box()).toHaveValue("");

  await page.getByRole("link", { name: "Money" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "RM9.99" })).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: "RM3.21" })).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: "RM4.44" })).toHaveCount(0);
});

test("deleting a mistaken payment makes the bill due again", async () => {
  await page.getByRole("link", { name: "Bills" }).click();
  await page.getByRole("button", { name: "Pay TNB" }).click();
  await expect(page.getByText("No bills yet")).toBeVisible();
  await page.getByRole("link", { name: "Money" }).click();
  await page.getByRole("button", { name: /^TNB/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("status").filter({ hasText: "due again" })).toBeVisible();
  await page.getByRole("link", { name: "Bills" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "TNB" })).toContainText("5 Jan");
  // Bringing the payment back pays the bill again.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("No bills yet")).toBeVisible();
  await page.getByRole("link", { name: "Money" }).click();
  await expect(page.getByRole("button", { name: /^TNB/ })).toBeVisible();
});

test("unlocks even if a window was open, and leaves nothing in the page", async () => {
  await page.getByRole("button", { name: /^kopi/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await context.clearCookies();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // coming back to the app
  const unlock = page.getByRole("button", { name: "Unlock with Face ID" });
  await expect(unlock).toBeVisible();
  expect(await page.evaluate(() => document.body.innerText + document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, ""))).not.toMatch(/kopi|RM3\.21|lunch/);
  await unlock.click();
  await expect(box()).toBeVisible();
});

test("locks, hides everything, and unlocks with half a message still there", async () => {
  await box().fill("dinner 20");
  await context.clearCookies(); // as if 12 hours passed
  await save().click();
  await expect(page.getByRole("button", { name: "Unlock with Face ID" })).toBeVisible();
  await expect(page.getByText("RM3.21")).toHaveCount(0);
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await expect(box()).toHaveValue("dinner 20");
  await save().click();
  await expect(page.getByRole("listitem").filter({ hasText: "RM20.00" })).toBeVisible();
});

test("shows this device, and Lock now works", async () => {
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("My iPhone")).toBeVisible();
  await page.getByRole("button", { name: "Lock now" }).click();
  await expect(page.getByRole("button", { name: "Unlock with Face ID" })).toBeVisible();
  expect((await context.request.post("/api/store", { data: { op: "export", args: {} }, headers: { origin: "http://localhost:3124" } })).status()).toBe(401);
});

test("the reminder needs its secret", async () => {
  expect((await context.request.post("/api/remind?when=night")).status()).toBe(401);
  const ok = await context.request.post("/api/remind?when=morning", { headers: { authorization: "Bearer remind-only-for-tests" } });
  expect(await ok.json()).toEqual({ sent: 0 });
});

test("opens without a connection, but keeps no data on the phone", async () => {
  await page.getByRole("button", { name: "Unlock with Face ID" }).click();
  await page.getByRole("link", { name: "Money" }).click();
  await expect(page.getByText("RM3.21")).toBeVisible();
  const kept = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) urls.push(new URL(r.url).pathname);
    return { urls, local: Object.keys(localStorage) };
  });
  expect(kept.urls.length).toBeGreaterThan(0);
  expect(kept.urls.filter((u) => u.startsWith("/api"))).toEqual([]);
  expect(kept.local).toEqual([]);
});
