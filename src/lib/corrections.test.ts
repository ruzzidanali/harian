import { expect, it } from "vitest";
import { readDetail } from "@/brain/read";
import { testBrain } from "@/brain/testBrain";
import type { Confirmed, ExportData, Guess, NewMessage } from "@/store/types";
import { relabel, toExamples } from "./corrections";
import { buildMessage } from "./rows";

const day = "2026-12-30";
const brain = testBrain();
const guess = (raw: string, tags: Guess["tags"], over: Partial<Guess> = {}): Guess =>
  ({ raw, tags, type: "expense", amountSen: null, date: day, name: "", category: "other", ...over });
const saved = (over: Partial<Exclude<Confirmed, null>>): Exclude<Confirmed, null> =>
  ({ type: "expense", amountSen: 1200, date: day, name: "lunch", category: "food", repeats: "once", ...over });

const all = ({ rows, ...message }: NewMessage): ExportData => ({ ...rows, messages: [message] });

it("keeps the labels when nothing was changed", () => {
  const items = readDetail("Lunch rm12 semalam", brain, day);
  const i = items[0];
  const m = buildMessage("a", "Lunch rm12 semalam", day, "v1", items, [saved({ name: i.name, date: i.date })]);
  expect(toExamples(all(m))).toEqual([{ id: "a:0", tokens: ["lunch", "rm", "12", "semalam"], tags: ["B-NAME", "B-AMOUNT", "I-AMOUNT", "B-DATE"], type: "expense", category: "food" }]);
});

it("moves the labels to what you corrected", () => {
  expect(relabel(guess("lunch 2 rm12 semalam", ["O", "B-AMOUNT", "O", "O", "O"], { amountSen: 200 }), saved({ date: "2026-12-29" }), day))
    .toEqual(["B-NAME", "O", "B-AMOUNT", "I-AMOUNT", "B-DATE"]);
  expect(relabel(guess("call mak esok", ["B-NAME", "O", "O"], { name: "call" }), saved({ type: "task", name: "call mak", amountSen: null, date: "2026-12-31" }), day))
    .toEqual(["B-NAME", "I-NAME", "B-DATE"]);
  expect(relabel(guess("penat 12", ["B-NAME", "B-AMOUNT"]), saved({ type: "diary", name: "penat 12", amountSen: null }), day)).toEqual(["O", "O"]);
});

it("leaves out what it can't match to a word", () => {
  expect(relabel(guess("lunch 12", ["B-NAME", "B-AMOUNT"], { name: "lunch", amountSen: 1200 }), saved({ name: "nasi lemak" }), day)).toBeNull();
  expect(relabel(guess("lunch 12", ["B-NAME", "B-AMOUNT"], { name: "lunch", amountSen: 1200 }), saved({ amountSen: 1300 }), day)).toBeNull();
  expect(relabel(guess("lunch 12", ["B-NAME", "B-AMOUNT"], { name: "lunch", amountSen: 1200 }), saved({ date: "2026-12-01" }), day)).toBeNull();
});

it("skips items you left out", () => {
  const items = readDetail("lunch 12", brain, day);
  expect(toExamples(all(buildMessage("a", "lunch 12", day, "v1", items, [null])))).toEqual([]);
});

it("does not teach that both numbers are the amount", () => {
  expect(relabel(guess("pau 6 12", ["B-NAME", "B-AMOUNT", "I-AMOUNT"], { name: "pau", amountSen: 1200 }), saved({ name: "pau" }), day)).toEqual(["B-NAME", "O", "B-AMOUNT"]);
});

it("uses later changes, and forgets deleted rows", () => {
  const items = readDetail("lunch 2 rm12", brain, day);
  const data = all(buildMessage("a", "lunch 2 rm12", day, "v1", items, [saved({ amountSen: 200 })]));
  data.money[0] = { ...data.money[0], amount_sen: 1200, category: "fun" };
  expect(toExamples(data)[0]).toMatchObject({ tags: ["B-NAME", "O", "B-AMOUNT", "I-AMOUNT"], category: "fun" });
  data.money = [];
  expect(toExamples(data)).toEqual([]);
});
