import { randomUUID as id } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { nextDue } from "@/lib/repeat";
import { totals } from "@/lib/totals";
import { testDb } from "@/server/testDb";
import { demoStore } from "./demo";
import { args, type Op } from "./schema";
import type { BillRow, ExportData, NewMessage, Store } from "./types";

const empty = (): ExportData => ({ money: [], bills: [], tasks: [], diary: [], messages: [] });
let current: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => { current = await testDb(); });

/** The private store without the network: same checks, same database functions. */
function privateStore(): Store {
  const call = async (op: Op, a: object = {}) => (await current.db(op, args[op].parse(JSON.parse(JSON.stringify(a))))) as never;
  return {
    money: (from, to) => call("money", { from, to }), bills: () => call("bills"), tasks: () => call("tasks"),
    diary: (from, to) => call("diary", { from, to }), saveMessage: (m) => call("save_message", m), undoMessage: (i) => call("undo_message", { id: i }),
    payBill: (p) => call("pay_bill", p), put: (table, row) => call("put", { table, row }),
    remove: (table, i) => call("remove", { table, id: i }), exportAll: () => call("export"),
  };
}

const lunch = (): NewMessage => ({
  id: id(), text: "lunch 12, call mak esok, penat", day: "2026-12-30", guess: [], confirmed: [], model_version: "v1",
  rows: {
    money: [{ id: id(), direction: "out", amount_sen: 1200, name: "lunch", category: "food", date: "2026-12-30", bill_id: null, bill_due: null, message_id: null }],
    bills: [], tasks: [{ id: id(), title: "call mak", due_date: "2026-12-31", done_at: null, message_id: null }],
    diary: [{ id: id(), date: "2026-12-30", text: "penat", message_id: null }],
  },
});
const rent = (over: Partial<BillRow> = {}): BillRow =>
  ({ id: id(), name: "Sewa", amount_sen: 90000, next_due: "2027-01-31", due_day: 31, repeats: "monthly", active: true, message_id: null, ...over });

describe.each(["private", "demo"])("%s store", (kind) => {
  let store: Store;
  beforeEach(async () => {
    if (kind === "demo") store = demoStore(null, empty);
    else {
      await current.pg.exec("delete from money; delete from bills; delete from tasks; delete from diary; delete from messages");
      store = privateStore();
    }
  });
  const december = () => store.money("2026-12-01", "2026-12-31");

  it("saves everything in a message, once", async () => {
    const m = lunch();
    expect(await store.saveMessage(m)).toBe(true);
    expect(await store.saveMessage(m)).toBe(false);
    const other = lunch();
    expect(await store.saveMessage({ ...m, rows: other.rows })).toBe(false); // same id, new row ids
    expect(await december()).toHaveLength(1);
    expect((await december())[0]).toMatchObject({ amount_sen: 1200, date: "2026-12-30", message_id: m.id });
    expect((await store.tasks()).map((t) => t.title)).toEqual(["call mak"]);
    expect((await store.diary("2026-12-30", "2026-12-30")).map((d) => d.text)).toEqual(["penat"]);
    await store.undoMessage(m.id);
    expect(await december()).toEqual([]);
    expect(await store.tasks()).toEqual([]);
    expect((await store.exportAll()).messages).toEqual([]);
  });

  it("pays a bill once and moves it on", async () => {
    const bill = rent();
    await store.put("bills", bill);
    const pay = { bill_id: bill.id, due: bill.next_due, next: nextDue(bill), date: "2026-12-30", amount_sen: 90000, category: "home" as const, money_id: id() };
    expect(await store.payBill(pay)).toBe(true);
    expect(await store.payBill({ ...pay, money_id: id() })).toBe(false);
    expect((await store.bills())[0].next_due).toBe("2027-02-28");
    expect(await december()).toMatchObject([{ name: "Sewa", amount_sen: 90000, direction: "out", bill_id: bill.id }]);
    await store.remove("money", pay.money_id);
    expect((await store.bills())[0].next_due).toBe("2027-01-31");
    expect(await december()).toEqual([]);
  });

  it("finishes a one-time bill, and undo brings it back", async () => {
    const bill = rent({ repeats: "once" });
    await store.put("bills", bill);
    const money_id = id();
    await store.payBill({ bill_id: bill.id, due: bill.next_due, next: null, date: "2026-12-30", amount_sen: 1, category: "home", money_id });
    expect(await store.bills()).toEqual([]);
    await store.remove("money", money_id);
    expect(await store.bills()).toHaveLength(1);
  });

  it("deleting an older payment leaves the bill alone", async () => {
    let bill = rent();
    await store.put("bills", bill);
    const paid: string[] = [];
    for (let i = 0; i < 2; i++) {
      const money_id = id();
      await store.payBill({ bill_id: bill.id, due: bill.next_due, next: nextDue(bill), date: "2026-12-30", amount_sen: 5, category: "home", money_id });
      paid.push(money_id);
      [bill] = await store.bills();
    }
    expect(bill.next_due).toBe("2027-03-31");
    await store.remove("money", paid[0]);
    expect((await store.bills())[0].next_due).toBe("2027-03-31");
    await store.remove("money", paid[1]);
    expect((await store.bills())[0].next_due).toBe("2027-02-28");
  });

  it("edits, deletes and brings back a row", async () => {
    await store.saveMessage(lunch());
    const [row] = await december();
    await store.put("money", { ...row, amount_sen: 1550, category: "fun" });
    const [changed] = await december();
    expect(changed).toMatchObject({ amount_sen: 1550, category: "fun" });
    await store.remove("money", row.id);
    expect(await december()).toEqual([]);
    await store.put("money", changed);
    expect(await december()).toMatchObject([{ id: row.id, amount_sen: 1550 }]);
  });

  it("keeps the payment when its bill is deleted", async () => {
    const bill = rent();
    await store.put("bills", bill);
    await store.payBill({ bill_id: bill.id, due: bill.next_due, next: "2027-02-28", date: "2026-12-30", amount_sen: 5, category: "home", money_id: id() });
    await store.remove("bills", bill.id);
    expect(await december()).toMatchObject([{ bill_id: null }]);
  });

  it("shows open tasks and recently finished ones", async () => {
    const task = (title: string, done_at: string | null) => store.put("tasks", { id: id(), title, due_date: null, done_at, message_id: null });
    await task("open", null);
    await task("just done", new Date().toISOString());
    await task("old", "2026-01-01T00:00:00Z");
    expect((await store.tasks()).map((t) => t.title)).toEqual(["open", "just done"]);
  });

  it("adds up exactly", async () => {
    for (const sen of [10, 20, 2999]) await store.put("money", { id: id(), direction: "out", amount_sen: sen, name: "x", category: "food", date: "2026-12-01", bill_id: null, bill_due: null, message_id: null });
    await store.put("money", { id: id(), direction: "in", amount_sen: 300000, name: "gaji", category: null, date: "2026-12-31", bill_id: null, bill_due: null, message_id: null });
    await store.put("money", { id: id(), direction: "in", amount_sen: 1, name: "next year", category: null, date: "2027-01-01", bill_id: null, bill_due: null, message_id: null });
    expect(totals(await december())).toMatchObject({ inSen: 300000, outSen: 3029, byCategory: { food: 3029, home: 0 } });
  });
});

it("saves all of a message or none of it", async () => {
  const m = lunch();
  m.rows.tasks[0].title = "x".repeat(201); // the database refuses this one
  await expect(current.db("save_message", m)).rejects.toThrow();
  expect(await current.db("export")).toMatchObject({ messages: [] });
});

it("shuts out the public keys", async () => {
  for (const role of ["anon", "authenticated"]) {
    await current.pg.exec(`set role ${role}`);
    for (const t of ["messages", "money", "bills", "tasks", "diary", "devices", "challenges", "setup_guard"])
      await expect(current.pg.query(`select * from public.${t}`), t).rejects.toThrow(/permission denied/);
    const { rows } = await current.pg.query<{ f: string }>(
      "select oid::regprocedure::text f from pg_proc where pronamespace = 'public'::regnamespace and proname like 'h\\_%' and has_function_privilege(current_user, oid, 'execute')");
    expect(rows).toEqual([]);
  }
  await current.pg.exec("reset role; set role service_role");
});

it("refuses bad data before the database", () => {
  const row = lunch().rows.money[0];
  for (const bad of [{ amount_sen: 12.5 }, { amount_sen: 0 }, { amount_sen: -5 }, { date: "2026-02-30" }, { name: " " }, { category: "x" }])
    expect(args.put.safeParse({ table: "money", row: { ...row, ...bad } }).success, JSON.stringify(bad)).toBe(false);
  expect(args.put.safeParse({ table: "bills", row: rent({ next_due: null }) }).success).toBe(false);
});

it("keeps the 31st through short months", () => {
  let bill = rent();
  const seen = [bill.next_due];
  for (let i = 0; i < 4; i++) { bill = { ...bill, next_due: nextDue(bill) }; seen.push(bill.next_due); }
  expect(seen).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
  expect(nextDue({ next_due: "2028-02-29", due_day: 29, repeats: "yearly" })).toBe("2029-02-28");
  expect(nextDue({ next_due: "2026-12-05", due_day: 5, repeats: "monthly" })).toBe("2027-01-05");
});
