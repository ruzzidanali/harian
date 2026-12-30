/** The demo store: made-up data that lives only in the visitor's browser. */
import type { ExportData, Store, TableName, Tables } from "./types";

const KEY = "harian-demo";
type Box = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Stamped = { created_at: string };

const order = (...keys: (string | number)[][]) => {
  const [a, b] = keys;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
};

export function demoStore(box: Box | null, seed: () => ExportData): Store & { reset(): void } {
  let data: ExportData;
  const load = () => {
    try {
      const saved = JSON.parse(box?.getItem(KEY) ?? "null");
      if (saved && ["money", "bills", "tasks", "diary", "messages"].every((k) => Array.isArray(saved[k]))) return saved as ExportData;
    } catch { /* start again below */ }
    return seed();
  };
  const keep = () => { try { box?.setItem(KEY, JSON.stringify(data)); } catch { /* the demo still works, just not after a reload */ } };
  data = load();
  let clock = 0;
  const stamp = <T extends object>(row: T) => ({ created_at: `${new Date().toISOString()}${String(clock++).padStart(6, "0")}`, ...row });
  const made = (r: unknown) => (r as Partial<Stamped>).created_at ?? "";
  const copy = <T>(v: T): T => structuredClone(v);

  function put<T extends TableName>(table: T, row: Tables[T]) {
    const rows = data[table] as Tables[T][];
    const at = rows.findIndex((r) => r.id === row.id);
    if (at >= 0) rows[at] = { ...rows[at], ...copy(row) };
    else rows.push(stamp(copy(row)));
  }
  const drop = (table: TableName, test: (r: Tables[TableName]) => boolean) => {
    (data as Record<TableName, Tables[TableName][]>)[table] = data[table].filter((r) => !test(r));
  };

  return {
    async money(from, to) {
      return copy(data.money.filter((m) => m.date >= from && m.date <= to))
        .sort((a, b) => order([b.date, made(b)], [a.date, made(a)]));
    },
    async bills() {
      return copy(data.bills.filter((b) => b.active)).sort((a, b) => order([a.next_due ?? "9", a.name], [b.next_due ?? "9", b.name]));
    },
    async tasks() {
      const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
      return copy(data.tasks.filter((t) => !t.done_at || t.done_at > week))
        .sort((a, b) => order([a.due_date ?? "9", made(a)], [b.due_date ?? "9", made(b)]));
    },
    async diary(from, to) {
      return copy(data.diary.filter((d) => d.date >= from && d.date <= to))
        .sort((a, b) => (a.date === b.date ? order([made(a)], [made(b)]) : a.date < b.date ? 1 : -1));
    },
    async saveMessage({ rows, ...message }) {
      if (data.messages.some((m) => m.id === message.id)) return false;
      data.messages.push(stamp(copy(message)));
      for (const table of ["money", "bills", "tasks", "diary"] as const)
        for (const row of rows[table]) put(table, { ...row, message_id: message.id });
      keep();
      return true;
    },
    async undoMessage(id) {
      for (const table of ["money", "bills", "tasks", "diary"] as const) drop(table, (r) => r.message_id === id);
      data.messages = data.messages.filter((m) => m.id !== id);
      keep();
    },
    async payBill(p) {
      const bill = data.bills.find((b) => b.id === p.bill_id);
      if (!bill || !bill.active || bill.next_due !== p.due) return false;
      put("money", { id: p.money_id, direction: "out", amount_sen: p.amount_sen, name: bill.name, category: p.category, date: p.date, bill_id: bill.id, bill_due: bill.next_due, message_id: null });
      bill.next_due = p.next ?? bill.next_due;
      bill.active = p.next !== null;
      keep();
      return true;
    },
    async put(table, row) { put(table, row); keep(); },
    async remove(table, id) {
      const paid = table === "money" ? data.money.find((m) => m.id === id) : undefined;
      drop(table, (r) => r.id === id);
      const bill = paid && data.bills.find((b) => b.id === paid.bill_id);
      const later = data.money.some((m) => m.bill_id === paid?.bill_id && ((m.bill_due ?? "") > (paid?.bill_due ?? "") || made(m) > made(paid)));
      if (bill && !later) Object.assign(bill, { active: true, next_due: paid.bill_due ?? bill.next_due });
      if (table === "bills") for (const m of data.money) if (m.bill_id === id) m.bill_id = null;
      keep();
    },
    async exportAll() { return copy(data); },
    reset() { try { box?.removeItem(KEY); } catch { /* nothing to clear */ } data = seed(); keep(); },
  };
}
