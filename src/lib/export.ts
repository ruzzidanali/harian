import { strToU8, zipSync } from "fflate";
import type { ExportData } from "@/store/types";

/** Spreadsheets run text that starts with = + - or @, so those get a ' in front. */
const cell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
export const toCsv = (head: string[], rows: unknown[][]) => "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
const rm = (sen: number | null) => (sen === null ? null : `${Math.floor(sen / 100)}.${String(sen % 100).padStart(2, "0")}`);
const num = (sen: number | null) => (sen === null ? null : Number(rm(sen)));

export function exportZip(d: ExportData): Uint8Array {
  return zipSync({
    "money.csv": strToU8(toCsv(["date", "in or out", "amount (RM)", "name", "category"], d.money.map((m) => [m.date, m.direction, num(m.amount_sen), m.name, m.category]))),
    "bills.csv": strToU8(toCsv(["name", "amount (RM)", "next due", "repeats", "still active"], d.bills.map((b) => [b.name, num(b.amount_sen), b.next_due, b.repeats, b.active ? "yes" : "no"]))),
    "tasks.csv": strToU8(toCsv(["title", "due", "done at"], d.tasks.map((t) => [t.title, t.due_date, t.done_at]))),
    "diary.csv": strToU8(toCsv(["date", "text"], d.diary.map((e) => [e.date, e.text]))),
    "everything.json": strToU8(JSON.stringify(d, null, 2)),
  });
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
