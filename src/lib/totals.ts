import { CATEGORIES, type Category } from "@/brain/model";
import type { MoneyRow } from "@/store/types";

export function totals(rows: MoneyRow[]) {
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  let inSen = 0, outSen = 0;
  for (const r of rows) {
    if (r.direction === "in") inSen += r.amount_sen;
    else {
      outSen += r.amount_sen;
      byCategory[r.category ?? "other"] += r.amount_sen;
    }
  }
  return { inSen, outSen, byCategory };
}
