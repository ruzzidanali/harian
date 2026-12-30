"use client";
import { useEffect, useRef, useState } from "react";
import { parseAmount } from "@/brain/amount";
import { CATEGORIES, type Category } from "@/brain/model";
import { CATEGORY_NAME } from "@/components/words";
import { nextDue } from "@/lib/repeat";
import type { BillRow, DiaryRow, MoneyRow, Repeats, TaskRow } from "@/store/types";
import { useApp } from "./context";
import { senToText } from "./draft";

type Props = { onClose: () => void; onPay?: (sen: number) => void } & (
  | { table: "money"; row: MoneyRow } | { table: "bills" | "pay"; row: BillRow } | { table: "tasks"; row: TaskRow } | { table: "diary"; row: DiaryRow });

const HEAD = { money: "Change this", bills: "Change this bill", pay: "How much did you pay?", tasks: "Change this", diary: "Change this" };

/** Changes or deletes one row. */
export function Editor(props: Props) {
  const { table, row, onClose, onPay } = props;
  const { store, change } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (n: string) => String(f.get(n) ?? "").trim();
    const typed = text("amount");
    const sen = typed ? parseAmount(typed) : null;
    if (typed && sen === null) return setError("That amount isn’t clear. Try 12.50");
    if (table === "pay") return sen ? onPay?.(sen) : setError("How much was it?");
    let run: () => Promise<void>;
    let back: () => Promise<void>;
    if (table === "money") {
      if (!sen) return setError("How much was it?");
      const next: MoneyRow = { ...row, name: text("name"), amount_sen: sen, date: text("date"), category: row.direction === "out" ? (text("category") as Category) : null };
      [run, back] = [() => store.put("money", next), () => store.put("money", row)];
    } else if (table === "bills") {
      const due = text("date") || null;
      const repeats = text("repeats") as Repeats;
      if (repeats !== "once" && !due) return setError("A repeating bill needs a date.");
      // Keep "the 31st" unless the date was changed.
      const due_day = due === row.next_due ? row.due_day : due ? Number(due.slice(8)) : null;
      const next: BillRow = { ...row, name: text("name"), amount_sen: sen, next_due: due, due_day, repeats };
      [run, back] = [() => store.put("bills", next), () => store.put("bills", row)];
    } else if (table === "tasks") {
      const next: TaskRow = { ...row, title: text("name"), due_date: text("date") || null };
      [run, back] = [() => store.put("tasks", next), () => store.put("tasks", row)];
    } else {
      const next: DiaryRow = { ...(row as DiaryRow), text: text("text"), date: text("date") };
      [run, back] = [() => store.put("diary", next), () => store.put("diary", row as DiaryRow)];
    }
    setBusy(true);
    if (await change(run, { text: "Changed", undo: back })) onClose();
    else { setBusy(false); setError("That wasn’t saved. Try again."); }
  }

  /** A deleted payment comes back as a payment, so the bill moves on again too. */
  async function putBack(paid: MoneyRow) {
    const bill = paid.bill_id ? (await store.bills()).find((b) => b.id === paid.bill_id && b.next_due === paid.bill_due) : undefined;
    if (bill) await store.payBill({ bill_id: bill.id, due: bill.next_due, next: nextDue(bill), date: paid.date, amount_sen: paid.amount_sen, category: paid.category ?? "other", money_id: paid.id });
    await store.put("money", paid);
  }

  async function remove() {
    if (table === "pay") return;
    const back = () =>
      table === "money" ? putBack(row) : table === "bills" ? store.put("bills", row)
        : table === "tasks" ? store.put("tasks", row) : store.put("diary", row as DiaryRow);
    setBusy(true);
    const isPayment = table === "money" && row.bill_id !== null;
    if (await change(() => store.remove(table, row.id), { text: isPayment ? "Deleted. The bill is due again" : "Deleted", undo: back })) onClose();
    else setBusy(false);
  }

  const id = `edit-${row.id}`;
  const date = table === "money" || table === "diary" || table === "tasks" ? ("due_date" in row ? row.due_date : "date" in row ? row.date : null) : table === "bills" ? row.next_due : null;
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) onClose(); }} aria-labelledby={id}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-rule bg-paper p-0 text-ink backdrop:bg-black/40">
      <form onSubmit={save} className="p-5">
        <h2 id={id} className="text-xl font-bold">{HEAD[table]}</h2>
        {table === "pay" && <p className="mt-1 text-soft">{row.name}</p>}
        {table === "diary" && <Field label="Diary"><textarea name="text" required rows={6} maxLength={5000} defaultValue={row.text} className="field" /></Field>}
        {(table === "money" || table === "bills" || table === "tasks") && (
          <Field label={table === "tasks" ? "To do" : "What"}><input name="name" required maxLength={200} defaultValue={table === "tasks" ? row.title : row.name} className="field" /></Field>
        )}
        {(table === "money" || table === "bills" || table === "pay") && (
          <Field label="Amount (RM)"><input name="amount" inputMode="decimal" autoFocus={table === "pay"} defaultValue={senToText(row.amount_sen)} className="field" /></Field>
        )}
        {table === "money" && row.direction === "out" && (
          <Field label="Category"><select name="category" defaultValue={row.category ?? "other"} className="field">{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_NAME[c]}</option>)}</select></Field>
        )}
        {table !== "pay" && <Field label={table === "bills" ? "Due" : "Date"}><input name="date" type="date" required={table === "money" || table === "diary"} defaultValue={date ?? ""} className="field" /></Field>}
        {table === "bills" && (
          <Field label="Repeats"><select name="repeats" defaultValue={row.repeats} className="field"><option value="once">Once</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select></Field>
        )}
        <p role="alert" className="mt-3 min-h-6">{error}</p>
        <div className="mt-2 flex gap-2">
          <button className="btn" disabled={busy}>{table === "pay" ? "Pay" : "Save"}</button>
          <button type="button" className="btn-line" onClick={onClose}>Cancel</button>
          {table !== "pay" && <button type="button" className="ml-auto min-h-11 px-2 underline underline-offset-4" disabled={busy} onClick={remove}>Delete</button>}
        </div>
      </form>
    </dialog>
  );
}
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="mt-4 block"><span className="mb-1 block font-semibold">{label}</span>{children}</label>;
