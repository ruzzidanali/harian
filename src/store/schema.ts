/** Checks everything the browser sends before it reaches the database. */
import { z } from "zod";
import { CATEGORIES, TAGS, TYPES } from "@/brain/model";

const id = z.uuid();
const date = z.iso.date();
const amount = z.number().int().min(1).max(100_000_000);
const name = z.string().trim().min(1).max(200);
const category = z.enum(CATEGORIES);
const repeats = z.enum(["once", "monthly", "yearly"]);

export const money = z.object({
  id, direction: z.enum(["in", "out"]), amount_sen: amount, name, category: category.nullable(), date,
  bill_id: id.nullable(), bill_due: date.nullable(), message_id: id.nullable(),
});
export const bills = z.object({
  id, name, amount_sen: amount.nullable(), next_due: date.nullable(), due_day: z.number().int().min(1).max(31).nullable(),
  repeats, active: z.boolean(), message_id: id.nullable(),
}).refine((b) => b.repeats === "once" || (b.next_due && b.due_day), "A repeating bill needs a date");
export const tasks = z.object({
  id, title: name, due_date: date.nullable(), done_at: z.iso.datetime({ offset: true }).nullable(), message_id: id.nullable(),
});
export const diary = z.object({ id, date, text: z.string().trim().min(1).max(5000), message_id: id.nullable() });

const guess = z.object({
  raw: z.string().max(500), type: z.enum(TYPES), amountSen: amount.nullable(), date: date.nullable(), name: z.string().max(500),
  category: category.nullable(), tags: z.array(z.enum(TAGS)).max(32),
});
const confirmed = z.object({
  type: z.enum(TYPES), amountSen: amount.nullable(), date: date.nullable(), name: z.string().max(500), category: category.nullable(), repeats, row_id: id.optional(),
}).nullable();

export const args = {
  money: z.object({ from: date, to: date }),
  bills: z.object({}),
  tasks: z.object({}),
  diary: z.object({ from: date, to: date }),
  export: z.object({}),
  save_message: z.object({
    id, text: z.string().trim().min(1).max(500), day: date, guess: z.array(guess).max(10), confirmed: z.array(confirmed).max(10),
    model_version: z.string().max(60),
    rows: z.object({ money: z.array(money).max(10), bills: z.array(bills).max(10), tasks: z.array(tasks).max(10), diary: z.array(diary).max(10) }),
  }),
  undo_message: z.object({ id }),
  pay_bill: z.object({ bill_id: id, due: date.nullable(), next: date.nullable(), date, amount_sen: amount, category, money_id: id }),
  put: z.discriminatedUnion("table", [
    z.object({ table: z.literal("money"), row: money }),
    z.object({ table: z.literal("bills"), row: bills }),
    z.object({ table: z.literal("tasks"), row: tasks }),
    z.object({ table: z.literal("diary"), row: diary }),
  ]),
  remove: z.object({ table: z.enum(["money", "bills", "tasks", "diary"]), id }),
} as const;
export type Op = keyof typeof args;
