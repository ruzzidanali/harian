/** A card before it is saved. Kept apart from the screen so it can be tested. */
import { parseAmount } from "@/brain/amount";
import type { Category, MsgType } from "@/brain/model";
import type { Detail } from "@/brain/read";
import { looksLikeQuestion } from "@/lib/questions";
import { readRepeats } from "@/lib/repeat";
import { problem } from "@/lib/rows";
import type { Confirmed, Repeats } from "@/store/types";

export type Draft = {
  type: MsgType | null; amount: string; date: string; name: string; category: Category; repeats: Repeats;
  /** Date words it could not read. Cleared once you choose. */
  askDate: string | null; skip: boolean;
};

export const senToText = (sen: number | null) => (sen === null ? "" : sen % 100 ? (sen / 100).toFixed(2) : String(sen / 100));

export function toDraft(item: Detail): Draft {
  return {
    type: item.type !== "unsure" ? item.type : looksLikeQuestion(item.raw) ? "question" : null,
    amount: senToText(item.amountSen), date: item.date ?? "", name: item.name || item.text,
    category: item.category ?? "other", repeats: item.guess === "bill" ? readRepeats(item.raw) : "once",
    askDate: item.dateUnclear, skip: false,
  };
}

/** Choosing another type fills in what that type needs. */
export function withType(d: Draft, type: MsgType, item: Detail, today: string): Draft {
  const paid = type === "expense" || type === "income";
  const numbers = item.words.filter((w) => /^\d/.test(w.token)).map((w) => parseAmount(w.token)).filter((n) => n !== null);
  return {
    ...d, type,
    amount: d.amount || (paid || type === "bill") && numbers.length === 1 ? d.amount || senToText(numbers[0]) : "",
    date: d.date || (paid || type === "diary" ? (d.askDate ? "" : today) : ""),
    name: type === "diary" ? item.text : d.name === item.text && item.name ? item.name : d.name,
    repeats: type === "bill" ? readRepeats(item.raw) : "once",
  };
}

export function toConfirmed(d: Draft): Confirmed {
  if (d.skip || !d.type) return null;
  const usesMoney = d.type === "expense" || d.type === "income" || d.type === "bill";
  return {
    type: d.type, amountSen: usesMoney ? parseAmount(d.amount) : null, date: d.type === "question" ? null : d.date || null,
    name: d.name, category: d.type === "expense" ? d.category : null, repeats: d.type === "bill" ? d.repeats : "once",
  };
}

export function draftProblem(d: Draft): string | null {
  if (d.skip || d.type === "question") return null;
  if (!d.type) return "What is this?";
  const c = toConfirmed(d)!;
  if (d.type === "bill" && d.amount.trim() && !c.amountSen) return "That amount isn’t clear";
  if (d.askDate && d.type !== "diary") return `Which day is “${d.askDate}”?`;
  return problem(c);
}
