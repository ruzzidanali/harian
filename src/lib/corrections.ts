/** Turns what you confirmed back into labelled examples the model can learn from. */
import { parseAmount } from "@/brain/amount";
import { parseDate } from "@/brain/date";
import type { Tag } from "@/brain/model";
import { clean, tokenSpans } from "@/brain/tokens";
import type { Confirmed, ExportData, Guess } from "@/store/types";

type Part = "AMOUNT" | "DATE" | "NAME";
export type Example = { id: string; tokens: string[]; tags: Tag[]; type: string; category: string | null };

/**
 * The labels for one item, or null when we can't be sure which words you meant.
 * A wrong label teaches the model a mistake, so leaving it out is safer.
 */
export function relabel(guess: Guess, saved: Exclude<Confirmed, null>, day: string): Tag[] | null {
  const text = clean(guess.raw);
  const spans = tokenSpans(text);
  if (spans.length !== guess.tags.length) return null;
  const parts: (Part | null)[] = guess.tags.map((t) => (t === "O" ? null : (t.slice(2) as Part)));

  /** Marks the shortest run of words that passes the test. */
  const move = (part: Part, most: number, fits: (words: string) => boolean): boolean => {
    for (let size = 1; size <= Math.min(most, spans.length); size++)
      for (let at = 0; at + size <= spans.length; at++)
        if (fits(text.slice(spans[at].start, spans[at + size - 1].end))) {
          for (let i = 0; i < parts.length; i++) {
            if (i >= at && i < at + size) parts[i] = part;
            else if (parts[i] === part) parts[i] = null;
          }
          return true;
        }
    return false;
  };
  const clear = (part: Part) => parts.forEach((p, i) => { if (p === part) parts[i] = null; });

  if (saved.type === "diary" || saved.type === "question") return guess.tags.map(() => "O");
  const marked = (part: Part) => parts.includes(part);

  if (saved.type === "task" || saved.amountSen === null) clear("AMOUNT");
  // Compare with the marked words themselves: "pau 6 12" may have both numbers marked.
  else if (parseAmount(spans.filter((_, i) => parts[i] === "AMOUNT").map((s) => text.slice(s.start, s.end)).join(" ")) !== saved.amountSen) {
    if (!move("AMOUNT", 4, (w) => parseAmount(w) === saved.amountSen)) return null;
    const at = parts.indexOf("AMOUNT");
    if (at > 0 && spans[at - 1].token === "rm") parts[at - 1] = "AMOUNT";
  }

  const past = saved.type === "expense" || saved.type === "income";
  if (saved.date === null) clear("DATE");
  else if (saved.date !== guess.date || saved.type !== guess.type) {
    if (!move("DATE", 4, (w) => parseDate(w, day, past ? "past" : "future") === saved.date)) {
      if (past && saved.date === day) clear("DATE"); // no date words: today is what the app fills in
      else return null;
    }
  }

  if (saved.name.trim() !== guess.name || !marked("NAME")) {
    const want = tokenSpans(clean(saved.name)).map((s) => s.token).join(" ");
    if (!want || !move("NAME", 32, (w) => tokenSpans(w).map((s) => s.token).join(" ") === want)) return null;
  }
  return parts.map((p, i) => (p ? (`${i && parts[i - 1] === p ? "I" : "B"}-${p}` as Tag) : "O"));
}

/** What an item says now, after any later change in the app. null if you deleted it. */
function latest(saved: Exclude<Confirmed, null>, data: ExportData): Confirmed {
  if (!saved.row_id) return saved.type === "question" ? saved : null;
  const find = <T extends { id: string }>(rows: T[]) => rows.find((r) => r.id === saved.row_id);
  const money = find(data.money);
  if (money) return { ...saved, type: money.direction === "in" ? "income" : "expense", amountSen: money.amount_sen, date: money.date, name: money.name, category: money.category };
  const bill = find(data.bills); // its due date moves on after each payment, so keep the first one
  if (bill) return { ...saved, name: bill.name };
  const task = find(data.tasks);
  if (task) return { ...saved, name: task.title, date: task.due_date };
  return find(data.diary) ? saved : null;
}

export function toExamples(data: ExportData): Example[] {
  return data.messages.flatMap((m) =>
    m.guess.flatMap((g, i) => {
      const kept = m.confirmed[i];
      const saved = kept && latest(kept, data);
      const tags = saved && relabel(g, saved, m.day);
      return tags ? [{ id: `${m.id}:${i}`, tokens: tokenSpans(clean(g.raw)).map((s) => s.token), tags, type: saved.type,
        category: saved.type === "expense" ? saved.category : null }] : [];
    }));
}
