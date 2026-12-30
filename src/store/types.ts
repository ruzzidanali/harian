import type { Detail } from "@/brain/read";
import type { Category, MsgType, Tag } from "@/brain/model";

export type Repeats = "once" | "monthly" | "yearly";
export type MoneyRow = {
  id: string; direction: "in" | "out"; amount_sen: number; name: string; category: Category | null; date: string;
  bill_id: string | null; bill_due: string | null; message_id: string | null;
};
export type BillRow = {
  id: string; name: string; amount_sen: number | null; next_due: string | null; due_day: number | null;
  repeats: Repeats; active: boolean; message_id: string | null;
};
export type TaskRow = { id: string; title: string; due_date: string | null; done_at: string | null; message_id: string | null };
export type DiaryRow = { id: string; date: string; text: string; message_id: string | null };
export type Tables = { money: MoneyRow; bills: BillRow; tasks: TaskRow; diary: DiaryRow };
export type TableName = keyof Tables;
export type Rows = { [T in TableName]: Tables[T][] };

/** What the model read, small enough to keep. */
export type Guess = Pick<Detail, "raw" | "amountSen" | "date" | "name" | "category"> & { type: MsgType; tags: Tag[] };
/** What was saved after checking. null when that item was left out. */
export type Confirmed = {
  type: MsgType; amountSen: number | null; date: string | null; name: string; category: Category | null; repeats: Repeats;
  /** The row it became, so later changes to that row still count. */
  row_id?: string;
} | null;

export type SavedMessage = { id: string; text: string; day: string; guess: Guess[]; confirmed: Confirmed[]; model_version: string };
export type NewMessage = SavedMessage & { rows: Rows };
export type Payment = {
  bill_id: string; due: string | null; next: string | null; date: string; amount_sen: number; category: Category; money_id: string;
};
export type ExportData = Rows & { messages: SavedMessage[] };

/** Everything the screens can do with data. The private app and the demo each have their own version. */
export interface Store {
  money(from: string, to: string): Promise<MoneyRow[]>;
  bills(): Promise<BillRow[]>;
  tasks(): Promise<TaskRow[]>;
  diary(from: string, to: string): Promise<DiaryRow[]>;
  /** false if this message was already saved. */
  saveMessage(m: NewMessage): Promise<boolean>;
  undoMessage(id: string): Promise<void>;
  /** false if the bill was already paid or changed. */
  payBill(p: Payment): Promise<boolean>;
  put<T extends TableName>(table: T, row: Tables[T]): Promise<void>;
  /** Deleting a bill's latest payment makes the bill due again. */
  remove(table: TableName, id: string): Promise<void>;
  exportAll(): Promise<ExportData>;
}
