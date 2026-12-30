import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

/** Fails the test if the page talks to another site or logs an error. */
function watch(page: Page) {
  const bad: string[] = [];
  page.on("request", (r) => { if (!/^(http:\/\/localhost:3123|blob:|data:)/.test(r.url())) bad.push(r.url()); });
  page.on("request", (r) => { if (r.method() !== "GET") bad.push(`${r.method()} ${r.url()}`); });
  page.on("console", (m) => { if (m.type() === "error") bad.push(m.text()); });
  page.on("pageerror", (e) => bad.push(String(e)));
  return bad;
}
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

test("reads a message", async ({ page }) => {
  const bad = watch(page);
  await page.goto("/try");
  await expect(page.getByTestId("item")).toHaveCount(2);
  await page.getByLabel("Your message").fill("Lunch 12.50");
  await expect(page.getByTestId("item")).toHaveText(/Money out.*Food.*RM12\.50/s);
  await page.getByLabel("Your message").fill("12");
  await expect(page.getByTestId("item")).toContainText("Not sure what this is");
  await page.getByRole("button", { name: "call plumber tomorrow" }).click();
  await expect(page.getByTestId("item")).toContainText("To do");
  await page.getByLabel("Your message").fill("a".repeat(500));
  await noSideScroll(page);
  expect(bad).toEqual([]);
});

test("labels, keeps, downloads and opens messages", async ({ page }) => {
  const bad = watch(page);
  await page.goto("/label");
  await page.getByLabel("Your messages, one per line").fill("nasi lemak RM12\n😀\npenat\ncall mak esok");
  await page.getByRole("button", { name: "Add messages" }).click();
  await expect(page.getByRole("status")).toContainText("Skipped 1");
  const word = (i: number) => page.getByTestId("word").nth(i);
  const next = page.getByRole("button", { name: "Save and next" });

  await word(0).click(); await word(1).click();
  await page.getByRole("button", { name: "How much" }).click();
  await word(2).click(); await word(3).click();
  await page.getByRole("button", { name: "Money out" }).click();
  await expect(next).toBeDisabled(); // needs a category
  await page.getByRole("button", { name: "Food" }).click();
  await next.click();
  await page.getByRole("button", { name: "Diary", exact: true }).click();
  await next.click();

  await page.reload(); // nothing is lost
  await expect(page.getByTestId("count")).toHaveText("2 of 200 done");
  await page.getByRole("button", { name: "To do" }).click();
  await next.click();

  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download file" }).click();
  const got = await wait;
  expect(got.suggestedFilename()).toBe("real_test.jsonl");
  const path = await got.path();
  const rows = readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatchObject({ tokens: ["nasi", "lemak", "rm", "12"], tags: ["B-NAME", "I-NAME", "B-AMOUNT", "I-AMOUNT"], type: "expense", category: "food" });

  // Changing your mind about an edit loses nothing, even after a reload.
  await page.getByRole("button", { name: "Edit nasi lemak" }).click();
  await page.reload();
  await expect(page.getByTestId("count")).toHaveText("3 of 200 done");
  await page.getByRole("button", { name: "Edit nasi lemak" }).click();
  await page.getByRole("button", { name: "Transport" }).click();
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "nasi lemak" })).toContainText("Transport");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Edit penat" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("count")).toHaveText("2 of 200 done");
  await page.getByLabel("Choose a saved file").setInputFiles({ name: "x.jsonl", mimeType: "text/plain", buffer: readFileSync(path) });
  await expect(page.getByTestId("count")).toHaveText("3 of 200 done");
  await noSideScroll(page);
  expect(bad).toEqual([]);
});

test("two tabs do not erase each other", async ({ context }) => {
  const [a, b] = [await context.newPage(), await context.newPage()];
  const add = async (p: Page, text: string) => {
    await p.bringToFront();
    await p.getByLabel("Your messages, one per line").fill(text);
    await p.getByRole("button", { name: "Add messages" }).click();
    await p.getByRole("button", { name: "Diary", exact: true }).click();
    await p.getByRole("button", { name: "Save and next" }).click();
  };
  await a.goto("/label"); await b.goto("/label");
  await add(a, "penat"); await add(a, "hujan");
  await expect(b.getByTestId("count")).toHaveText("2 of 200 done");
  await add(b, "happy");
  await a.reload();
  await expect(a.getByTestId("count")).toHaveText("3 of 200 done");
});

test("explains itself", async ({ page }) => {
  const bad = watch(page);
  await page.goto("/how-it-works");
  await expect(page.getByRole("table")).toHaveCount(2);
  await noSideScroll(page);
  expect(bad).toEqual([]);
});
