import { expect, it } from "vitest";
import { readDetail } from "@/brain/read";
import { testBrain } from "@/brain/testBrain";
import { draftProblem, toConfirmed, toDraft, withType } from "./draft";

const brain = testBrain();
const today = "2026-12-30";
const item = (t: string) => readDetail(t, brain, today)[0];
const draft = (t: string) => toDraft(item(t));

it("is ready to save when everything was read", () => {
  const d = draft("lunch 12.50");
  expect(draftProblem(d)).toBeNull();
  expect(toConfirmed(d)).toMatchObject({ type: "expense", amountSen: 1250, date: today, name: "lunch", category: "food" });
});
it("asks what nonsense is, then fills in the rest", () => {
  const i = item("12");
  expect(draftProblem(toDraft(i))).toBe("What is this?");
  const d = withType(toDraft(i), "expense", i, today);
  expect(d).toMatchObject({ amount: "12", date: today });
});
it("asks about a date it could not read until one is chosen", () => {
  const d = { ...draft("lunch 12"), askDate: "blue moon", date: "" };
  expect(draftProblem(d)).toContain("blue moon");
  expect(draftProblem({ ...d, askDate: null, date: "2026-12-01" })).toBeNull();
});
it("needs a date for a repeating bill, not for a one-time bill", () => {
  const d = draft("astro 120 setiap bulan");
  expect(d).toMatchObject({ type: "bill", repeats: "monthly" });
  expect(draftProblem(d)).toBe("When is it due next?");
  expect(draftProblem({ ...d, repeats: "once" })).toBeNull();
});
it("refuses an unclear amount", () => {
  expect(draftProblem({ ...draft("lunch 12"), amount: "12 13" })).toBe("How much was it?");
  expect(draftProblem({ ...draft("tnb 85 due 5 jan"), amount: "abc" })).toContain("amount");
});
it("treats a topic and a time as a question when it isn't sure", () => {
  for (const t of ["food yesterday", "makan semalam", "food hari ni", "total food yesterday"]) expect(draft(t).type, t).toBe("question");
  for (const t of ["12", "asdf qwer"]) expect(draft(t).type, t).toBeNull();
  expect(draft("makan 12 hari ni")).toMatchObject({ type: "expense", amount: "12", date: today });
});
it("saves nothing for a skipped item", () => expect(toConfirmed({ ...draft("lunch 12"), skip: true })).toBeNull());
it("drops the amount when a card becomes a task", () => {
  const i = item("lunch 12");
  expect(toConfirmed(withType(toDraft(i), "task", i, today))).toMatchObject({ type: "task", amountSen: null });
});
