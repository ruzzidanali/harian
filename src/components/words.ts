import type { Category, MsgType } from "@/brain/model";

export const TYPE_NAME: Record<MsgType, string> = {
  expense: "Money out", income: "Money in", bill: "Bill", task: "To do", diary: "Diary", question: "Question",
};
export const CATEGORY_NAME: Record<Category, string> = {
  food: "Food", transport: "Transport", shopping: "Shopping", home: "Home", health: "Health", fun: "Fun", family: "Family", other: "Other",
};
export const showDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
