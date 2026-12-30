import { expect, it } from "vitest";
import { fromJsonl, type Row, toJsonl } from "./labels";

const row: Row = { text: "beli nasi lemak RM12", parts: [null, "NAME", "NAME", "AMOUNT", "AMOUNT"], type: "expense", category: "food" };

it("writes the format Python reads", () => {
  expect(JSON.parse(toJsonl([row]))).toEqual({
    tokens: ["beli", "nasi", "lemak", "rm", "12"], tags: ["O", "B-NAME", "I-NAME", "B-AMOUNT", "I-AMOUNT"],
    type: "expense", category: "food", text: "beli nasi lemak RM12" });
});
it("opens its own file again", () => expect(fromJsonl(toJsonl([row, row]))).toEqual({ rows: [row, row], bad: 0 }));
it("skips lines it cannot use", () => {
  expect(fromJsonl('nope\n{"text":"a b","tags":["O"],"type":"task"}\n{"text":"a","tags":["O"],"type":"expense"}\nnull')).toEqual({ rows: [], bad: 4 });
});
