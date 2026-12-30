/** The labelling page's data, kept separate so it can be tested. */
import { CATEGORIES, type Category, type MsgType, type Tag, TYPES } from "@/brain/model";
import { splitTokens } from "@/brain/tokens";

export type Part = "AMOUNT" | "DATE" | "NAME" | null;
export type Row = { text: string; parts: Part[]; type: MsgType; category: Category | null };

/** One line per message, in the format ml/score.py reads. */
export function toJsonl(rows: Row[]): string {
  return rows.map((row) => {
    const tags: Tag[] = row.parts.map((p, i) => (p ? (`${row.parts[i - 1] === p ? "I" : "B"}-${p}` as Tag) : "O"));
    return JSON.stringify({ tokens: splitTokens(row.text), tags, type: row.type, category: row.category, text: row.text }) + "\n";
  }).join("");
}

/** Checks anything from a file or browser storage before trusting it. */
export function toRow(value: unknown): Row | null {
  const v = value as Partial<Row> & { tags?: string[] };
  if (!v || typeof v.text !== "string" || !TYPES.includes(v.type as MsgType)) return null;
  const parts = v.parts ?? v.tags?.map((t) => (t === "O" ? null : t.slice(2)) as Part);
  if (!Array.isArray(parts) || parts.length !== splitTokens(v.text).length) return null;
  if (!parts.every((p) => p === null || p === "AMOUNT" || p === "DATE" || p === "NAME")) return null;
  const category = v.type === "expense" ? v.category : null;
  if (v.type === "expense" && !CATEGORIES.includes(category as Category)) return null;
  return { text: v.text, parts, type: v.type as MsgType, category: category ?? null };
}

export function fromJsonl(text: string): { rows: Row[]; bad: number } {
  const rows: Row[] = [];
  let bad = 0;
  for (const line of text.split(/\r?\n/).filter((l) => l.trim())) {
    let row: Row | null = null;
    try { row = toRow(JSON.parse(line)); } catch { /* counted below */ }
    if (row) rows.push(row); else bad++;
  }
  return { rows, bad };
}
