"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef, useState } from "react";
import { formatSen } from "@/brain/amount";
import { splitTokens } from "@/brain/tokens";
import { CATEGORY_NAME, showDate } from "@/components/words";
import { addDays } from "@/lib/days";
import { nextDue } from "@/lib/repeat";
import { newId } from "@/lib/rows";
import type { BillRow, MoneyRow, TaskRow } from "@/store/types";
import { useApp } from "./context";
import { Editor } from "./Editor";

export function dayName(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  if (date === addDays(today, 1)) return "Tomorrow";
  return showDate(date);
}

/**
 * After a tap the list moves up, so the second half of a double tap would land on the
 * NEXT row and pay or tick that one too. Ignore every such tap for a moment.
 */
let quietUntil = 0;
function firstTap(): boolean {
  if (Date.now() < quietUntil) return false;
  quietUntil = Date.now() + 900;
  return true;
}

/** One line in the notebook. A row you just added gets the highlighter. */
export function Line({ id, children }: { id: string; children: React.ReactNode }) {
  const { fresh } = useApp();
  const ref = useRef<HTMLLIElement>(null);
  const isNew = fresh.includes(id);
  useGSAP(() => {
    if (!isNew) return;
    gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(ref.current, { backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%", duration: 0.5, ease: "power2.out" });
      gsap.to(ref.current, { "--fade": 0, duration: 1, delay: 2.2 });
    });
  }, [isNew]);
  return <li ref={ref} className={`flex min-h-13 items-center gap-3 border-b border-rule ${isNew ? "fresh" : ""}`}>{children}</li>;
}

export function MoneyLine({ row }: { row: MoneyRow }) {
  const [open, setOpen] = useState(false);
  return (
    <Line id={row.id}>
      <button type="button" className="flex min-h-13 flex-1 items-center gap-3 text-left" onClick={() => setOpen(true)}>
        <span className="min-w-0 flex-1 truncate">{row.name}</span>
        <span className="text-sm text-soft">{row.category ? CATEGORY_NAME[row.category] : "Money in"}</span>
        <span className="min-w-24 text-right font-semibold">{row.direction === "in" ? "+" : ""}{formatSen(row.amount_sen)}</span>
      </button>
      {open && <Editor table="money" row={row} onClose={() => setOpen(false)} />}
    </Line>
  );
}

export function BillLine({ row }: { row: BillRow }) {
  const { today, change, refresh, store, brain } = useApp();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(false);
  const busy = useRef(false);
  const late = row.next_due !== null && row.next_due < today;

  async function pay(sen: number) {
    if (busy.current) return;
    busy.current = true;
    quietUntil = Date.now() + 900;
    const money_id = newId();
    const category = brain?.predict(splitTokens(row.name)).category ?? "home";
    let paid = true;
    await change(async () => {
      paid = await store.payBill({ bill_id: row.id, due: row.next_due, next: nextDue(row), date: today, amount_sen: sen, category, money_id });
      if (!paid) throw new Error("This bill was already paid or changed. Look again.");
    }, { text: `Paid ${row.name}, ${formatSen(sen)}`, undo: () => store.remove("money", money_id), fresh: [money_id] });
    if (!paid) refresh(); // shows the newest version
    quietUntil = Date.now() + 900;
    busy.current = false;
  }
  return (
    <Line id={row.id}>
      <button type="button" className="min-h-13 min-w-0 flex-1 py-1.5 text-left" onClick={() => setOpen(true)}>
        <span className="block truncate">{row.name}</span>
        <span className="block text-sm text-soft">
          {late && <strong className="text-ink">Late, </strong>}{row.next_due ? `due ${dayName(row.next_due, today).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase())}` : "no date"}{row.repeats === "monthly" ? ", every month" : row.repeats === "yearly" ? ", every year" : ""}
        </span>
      </button>
      <span className="font-semibold">{row.amount_sen ? formatSen(row.amount_sen) : ""}</span>
      <button type="button" className="btn-line" aria-label={`Pay ${row.name}`} onClick={() => { if (firstTap()) row.amount_sen ? void pay(row.amount_sen) : setAmount(true); }}>Pay</button>
      {open && <Editor table="bills" row={row} onClose={() => setOpen(false)} />}
      {amount && <Editor table="pay" row={row} onClose={() => setAmount(false)} onPay={(sen) => { setAmount(false); void pay(sen); }} />}
    </Line>
  );
}

export function TaskLine({ row }: { row: TaskRow }) {
  const { today, change, store } = useApp();
  const [open, setOpen] = useState(false);
  const done = row.done_at !== null;
  const tick = () => firstTap() && change(() => store.put("tasks", { ...row, done_at: done ? null : new Date().toISOString() }),
    { text: done ? "Back on the list" : "Done", undo: () => store.put("tasks", row) });
  return (
    <Line id={row.id}>
      <button type="button" role="checkbox" aria-checked={done} aria-label={row.title} onClick={tick} className="-ml-2.5 flex size-11 items-center justify-center">
        <span className="flex size-6 items-center justify-center rounded border-2 border-ink">
          {done && <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden="true"><path d="M5 12l5 5L19 7" /></svg>}
        </span>
      </button>
      <button type="button" className="min-h-13 min-w-0 flex-1 py-1.5 text-left" onClick={() => setOpen(true)}>
        <span className={`block truncate ${done ? "text-soft line-through" : ""}`}>{row.title}</span>
        {row.due_date && !done && <span className="block text-sm text-soft">{row.due_date < today && <strong className="text-ink">Late, </strong>}{dayName(row.due_date, today)}</span>}
      </button>
      {open && <Editor table="tasks" row={row} onClose={() => setOpen(false)} />}
    </Line>
  );
}

export const Title = ({ children }: { children: React.ReactNode }) => <h1 className="text-4xl leading-tight font-bold tracking-tight sm:text-5xl">{children}</h1>;
export const Sub = ({ children }: { children: React.ReactNode }) => <h2 className="mt-9 text-lg font-bold">{children}</h2>;
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="mt-2 text-soft">{children}</p>;
export const Failed = ({ error }: { error: string | null }) => (error ? <p role="alert" className="mt-4">{error}</p> : null);
