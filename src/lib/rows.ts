/** Turns checked cards into rows to save. */
import type { Detail } from "@/brain/read";
import type { Confirmed, Guess, NewMessage, Rows } from "@/store/types";

export const newId = () => crypto.randomUUID();

/** What still needs an answer before this can be saved, or null. */
export function problem(c: Exclude<Confirmed, null>): string | null {
  if ((c.type === "expense" || c.type === "income") && !c.amountSen) return "How much was it?";
  if (!c.name.trim()) return c.type === "diary" ? "Write something first" : "What is it for?";
  if ((c.type === "expense" || c.type === "income") && !c.date) return "Which day?";
  if (c.type === "bill" && c.repeats !== "once" && !c.date) return "When is it due next?";
  if (c.type !== "diary" && c.name.trim().length > 200) return "Use a shorter name";
  return null;
}

export function buildMessage(id: string, text: string, day: string, modelVersion: string, items: Detail[], confirmed: Confirmed[]): NewMessage {
  const rows: Rows = { money: [], bills: [], tasks: [], diary: [] };
  const linked = confirmed.map((c) => {
    if (!c) return null;
    const name = c.name.trim();
    const base = { id: newId(), message_id: id };
    if (c.type === "expense" || c.type === "income")
      rows.money.push({ ...base, direction: c.type === "income" ? "in" : "out", amount_sen: c.amountSen!, name, date: c.date!,
        category: c.type === "expense" ? (c.category ?? "other") : null, bill_id: null, bill_due: null });
    else if (c.type === "bill")
      rows.bills.push({ ...base, name, amount_sen: c.amountSen, next_due: c.date, due_day: c.date ? Number(c.date.slice(8)) : null, repeats: c.repeats, active: true });
    else if (c.type === "task") rows.tasks.push({ ...base, title: name, due_date: c.date, done_at: null });
    else if (c.type === "diary") rows.diary.push({ ...base, date: c.date ?? day, text: name });
    return { ...c, row_id: base.id };
  });
  const guess: Guess[] = items.map((i) => ({
    raw: i.raw, type: i.guess, amountSen: i.amountSen, date: i.date, name: i.name, category: i.category, tags: i.words.map((w) => w.tag),
  }));
  return { id, text, day, guess, confirmed: linked, model_version: modelVersion, rows };
}
