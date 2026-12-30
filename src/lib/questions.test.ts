import { randomUUID as id } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import { demoStore } from "@/store/demo";
import type { Store } from "@/store/types";
import { answer } from "./questions";

const today = "2026-12-30"; // Wednesday
let store: Store;
beforeAll(async () => {
  store = demoStore(null, () => ({ money: [], bills: [], tasks: [], diary: [], messages: [] }));
  const m = (direction: "in" | "out", amount_sen: number, category: "food" | "transport" | null, date: string, name = category === "transport" ? "petrol" : direction === "in" ? "gaji" : "lunch") =>
    store.put("money", { id: id(), direction, amount_sen, name, category, date, bill_id: null, bill_due: null, message_id: null });
  await m("out", 1200, "food", "2026-12-30"); await m("out", 800, "food", "2026-12-28"); await m("out", 500, "food", "2026-12-27");
  await m("out", 9900, "food", "2026-11-30"); await m("out", 5000, "transport", "2026-12-29"); await m("in", 300000, null, "2026-12-25");
  const b = (name: string, next_due: string | null, amount_sen: number | null) =>
    store.put("bills", { id: id(), name, amount_sen, next_due, due_day: 1, repeats: "once", active: true, message_id: null });
  await b("TNB", "2026-12-31", 8500); await b("Unifi", "2027-01-20", 12900); await b("Late", "2026-12-01", 100); await b("No date", null, null);
  const t = (title: string, due_date: string | null) => store.put("tasks", { id: id(), title, due_date, done_at: null, message_id: null });
  await t("today job", today); await t("tomorrow job", "2026-12-31"); await t("some day", null);
  await store.put("diary", { id: id(), date: "2026-12-29", text: "penat", message_id: null });
});

it.each([
  ["food this month", /RM25\.00 on food this month/], ["makan bulan ini", /RM25\.00/], ["berapa belanja makan minggu ni", /RM20\.00 on food this week/],
  ["berapa aku belanja bulan ni", /RM75\.00 spent this month/], ["how much did i spend last month", /RM99\.00 spent last month/],
  ["how much did i spend today", /RM12\.00 spent today/], ["berapa gaji masuk bulan ni", /RM3,000\.00 came in/],
  ["baki bulan ni", /leaves RM2,925\.00/], ["petrol semalam berapa", /RM50\.00 on “petrol” yesterday, 1 time/],
  ["bills due this week", /^2 bills due this week, RM86\.00\.$/], ["bil apa due bulan depan", /^2 bills/], ["unpaid bills", /^4 bills to pay, RM215\.00 plus some/],
  ["tasks today", /^1 thing to do today/], ["apa aku kena buat esok", /^1 thing to do tomorrow/], ["list tasks", /^3 things/],
  ["how much did i spend last year", /RM0\.00 spent last year/], ["berapa belanja bulan november", /RM99\.00 spent in November 2026/],
  ["how much did i spend on lunch this month", /RM25\.00 on “lunch” this month, 3 times/], ["berapa wedding bulan ni", /Nothing called “wedding” this month/],
  ["food and transport this month", /RM75\.00 on food and transport/], ["how much is my unifi bill", /^1 “unifi” bill to pay, RM129\.00/],
  ["overdue bills", /^1 late bill to pay, RM1\.00/], ["how much did i pay for bills this month", /No bills paid with the Pay button/],
  ["what's due this week", /^2 bills/], ["total spending this month", /RM75\.00 spent/], ["duit keluar hari ni", /RM12\.00 spent today/],
  ["what did i do yesterday", /diary yesterday/],
])("%s", async (q, want) => {
  const a = await answer(q, store, today);
  expect("text" in a ? a.text : "examples").toMatch(want);
});

it("offers examples when it can't answer", async () => {
  for (const q of ["siapa presiden", "?", "", "how much did i spend last 3 months", "how much did i spend last monday", "berapa belanja 2 minggu lepas", "food and petrol this month", "bills due in 3 days"]) expect(await answer(q, store, today)).toHaveProperty("examples");
});
