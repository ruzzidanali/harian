import { addMonths, endOfMonth } from "./days";
import type { BillRow, Repeats } from "@/store/types";

/** When the bill is due after this one, or null if it never comes back. A bill on the 31st stays on the 31st. */
export function nextDue(bill: Pick<BillRow, "next_due" | "due_day" | "repeats">): string | null {
  if (bill.repeats === "once" || !bill.next_due) return null;
  const first = addMonths(`${bill.next_due.slice(0, 7)}-01`, bill.repeats === "monthly" ? 1 : 12);
  const last = endOfMonth(first);
  const wanted = `${first.slice(0, 8)}${String(bill.due_day ?? Number(bill.next_due.slice(8))).padStart(2, "0")}`;
  return wanted < last ? wanted : last;
}

export function readRepeats(text: string): Repeats {
  if (/setiap bulan|tiap bulan|every month|monthly|bulanan|sebulan|per month/i.test(text)) return "monthly";
  if (/setiap tahun|tiap tahun|every year|yearly|tahunan|setahun|per year|annual/i.test(text)) return "yearly";
  return "once";
}
