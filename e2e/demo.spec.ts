import { expect, type Page, test } from "@playwright/test";

const box = (p: Page) => p.getByLabel("New message");
const cards = (p: Page) => p.getByTestId("card");
const save = (p: Page) => p.getByRole("button", { name: "Save", exact: true });
const toast = (p: Page) => p.getByRole("status").filter({ hasText: /\w/ }).last();

let bad: string[];
test.beforeEach(async ({ page }) => {
  bad = [];
  page.on("request", (r) => { if (/\/api\//.test(r.url()) || !/^(http:\/\/localhost:3123|blob:|data:)/.test(r.url())) bad.push(r.url()); });
  page.on("console", (m) => { if (m.type() === "error") bad.push(m.text()); });
  page.on("pageerror", (e) => bad.push(String(e)));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
test.afterEach(() => expect(bad, "no data requests, other sites or errors").toEqual([]));

test("logs an expense with one message and one tap", async ({ page }) => {
  await box(page).fill("cendol durian 7.35");
  await expect(cards(page)).toHaveCount(1);
  await save(page).click();
  await expect(toast(page)).toContainText("Saved");
  await expect(box(page)).toHaveValue("");
  await expect(page.getByRole("listitem").filter({ hasText: "RM7.35" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "RM7.35" })).toHaveCount(0);
});

test("saves once on a double tap, and with the Enter key", async ({ page }) => {
  await box(page).fill("kopi 3.33");
  await save(page).dblclick();
  await expect(page.getByRole("listitem").filter({ hasText: "RM3.33" })).toHaveCount(1);
  await box(page).fill("kopi 4.44");
  await box(page).press("Enter");
  await expect(page.getByRole("listitem").filter({ hasText: "RM4.44" })).toHaveCount(1);
});

test("lets you fix a card, and saves two items at once", async ({ page }) => {
  await box(page).fill("lunch 11.11, petrol 22.22");
  await expect(cards(page)).toHaveCount(2);
  await cards(page).nth(0).getByLabel(/^Category/).selectOption("fun");
  await cards(page).nth(1).getByLabel(/^Amount/).fill("33.33");
  await save(page).click();
  await expect(toast(page)).toContainText("Saved 2 items");
  await expect(page.getByRole("listitem").filter({ hasText: "RM11.11" })).toContainText("Fun");
  await expect(page.getByRole("listitem").filter({ hasText: "RM33.33" })).toBeVisible();
});

test("asks instead of guessing, and saves nothing by itself", async ({ page }) => {
  await box(page).fill("12");
  await expect(cards(page)).toContainText("What is this?");
  await expect(save(page)).toBeDisabled();
  await box(page).press("Enter");
  await expect(box(page)).toHaveValue("12");
  await cards(page).getByRole("button", { name: "Money out" }).click();
  await cards(page).getByLabel(/^What/).fill("roti canai");
  await save(page).click();
  await expect(page.getByRole("listitem").filter({ hasText: "roti canai" })).toBeVisible();
});

test("answers a question", async ({ page }) => {
  await box(page).fill("berapa belanja makan bulan ni");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByTestId("cards")).toContainText(/RM[\d,.]+ on food this month/);
});

test("can always be told that something is a question", async ({ page }) => {
  await box(page).fill("lunch yesterday");
  await cards(page).getByRole("button", { name: "Question" }).click();
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByTestId("cards")).toContainText(/“lunch” yesterday/);
});

test("pays a bill once and can undo it", async ({ page }) => {
  await page.getByRole("link", { name: "Bills" }).click();
  const unifi = page.getByRole("listitem").filter({ hasText: "Unifi" });
  await expect(unifi).toContainText("tomorrow");
  await page.getByRole("button", { name: "Pay Unifi" }).dblclick();
  await expect(toast(page)).toContainText("Paid Unifi, RM129.00");
  await expect(unifi).not.toContainText("tomorrow");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(unifi).toContainText("tomorrow");
  await page.waitForTimeout(1000); // taps right after a payment are ignored on purpose
  await expect(page.getByRole("listitem").filter({ hasText: "Sewa rumah" })).toBeVisible(); // the double tap paid only one bill
  await page.getByRole("button", { name: "Pay TNB" }).click();
  await page.getByLabel("Amount (RM)").fill("88.80");
  await page.getByRole("dialog").getByRole("button", { name: "Pay" }).click();
  await expect(toast(page)).toContainText("RM88.80");
});

test("ticks, edits and deletes", async ({ page }) => {
  await page.getByRole("link", { name: "To do" }).click();
  await page.getByRole("checkbox", { name: "call plumber" }).click();
  await expect(page.getByRole("checkbox", { name: "call plumber" })).toBeChecked();
  await page.getByRole("button", { name: /^baca buku/ }).click();
  await page.getByLabel("To do", { exact: true }).fill("baca dua buku");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("baca dua buku")).toBeVisible();
  await page.getByRole("button", { name: /^baca dua buku/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("baca dua buku")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("baca dua buku")).toBeVisible();
});

test("money, diary, settings and staying put after a reload", async ({ page }) => {
  await page.getByRole("link", { name: "Money" }).click();
  await expect(page.getByTestId("Out")).toContainText("RM");
  const now = await page.getByRole("heading", { level: 1 }).textContent();
  await page.getByRole("button", { name: "Month before" }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(now!);
  await page.getByRole("link", { name: "Diary" }).click();
  await page.getByLabel("What did you do today?").fill("Siap demo.");
  await page.getByRole("button", { name: "Save" }).click();
  await page.reload();
  await expect(page.getByText("Siap demo.")).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download everything" }).click();
  expect((await wait).suggestedFilename()).toMatch(/^harian-\d{4}-\d\d-\d\d\.zip$/);
  await page.getByRole("button", { name: "Start the demo again" }).click();
  await page.getByRole("link", { name: "Diary" }).click();
  await expect(page.getByText("Siap demo.")).toHaveCount(0);
});

test("fits the screen, with big enough buttons", async ({ page }) => {
  for (const path of ["/", "/money", "/bills", "/todo", "/diary", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (path === "/") await box(page).fill("lunch 12, petrol 50, tnb 85 due 5 jan, " + "x".repeat(60));
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    const small = await page.evaluate(() => [...document.querySelectorAll("button, select, input, a, textarea")].filter((e) => {
      const b = e.getBoundingClientRect();
      const inField = e.matches("input") && e.parentElement!.matches(".field");
      return b.width && !inField && b.height < 43.5 && !e.closest("p");
    }).map((e) => e.outerHTML.slice(0, 120)));
    expect(small, path).toEqual([]);
  }
});
