import { expect, it } from "vitest";
import type { Brain } from "./model";
import { read } from "./read";
import { testBrain } from "./testBrain";

const brain = testBrain();
const today = "2026-12-30";
const one = (text: string) => read(text, brain, today)[0];

it("reads the everyday messages", () => {
  expect(one("Lunch 12")).toMatchObject({ type: "expense", amountSen: 1200, date: today, name: "Lunch", category: "food" });
  expect(one("beli 2 ayam 15")).toMatchObject({ type: "expense", amountSen: 1500, category: "food" });
  expect(one("gaji masuk 3000")).toMatchObject({ type: "income", amountSen: 300000, date: today, category: null });
  expect(one("TNB 85 due 5 Jan")).toMatchObject({ type: "bill", amountSen: 8500, date: "2027-01-05", name: "TNB" });
  expect(one("call plumber tomorrow")).toMatchObject({ type: "task", amountSen: null, date: "2026-12-31", name: "call plumber" });
  expect(one("penat gila hari ni")).toMatchObject({ type: "diary", name: "penat gila hari ni" });
  expect(one("berapa belanja makan bulan ni")).toMatchObject({ type: "question" });
});

it("reads several items", () => {
  expect(read("lunch 12, petrol 50", brain, today).map((i) => [i.category, i.amountSen])).toEqual([["food", 1200], ["transport", 5000]]);
});

it("asks when something needed is missing or it is not sure", () => {
  expect(one("12").type).toBe("unsure");
  for (const text of ["asdf qwer", "hello", "ok", "what is the meaning of life", "zxcv"]) expect(one(text).type, text).toBe("unsure");
  expect(one("😀")).toMatchObject({ type: "unsure", raw: "😀" });
  expect(read("   ", brain, today)).toEqual([]);
});

const fake = (guess: Partial<ReturnType<Brain["predict"]>>): Brain => ({
  version: "t", predict: (t) => ({ type: "expense", typeSure: 1, category: "food", tags: t.map(() => "O"), ...guess }) });

it("never takes a word as an amount", () => {
  const item = read("jadi kek", fake({ tags: ["B-AMOUNT", "B-NAME"] }), today)[0];
  expect(item).toMatchObject({ type: "unsure", amountSen: null });
});

it("draws the line at 60%", () => {
  const tags = ["B-NAME", "B-AMOUNT"] as const;
  expect(read("kek 5", fake({ typeSure: 0.59, tags: [...tags] }), today)[0].type).toBe("unsure");
  expect(read("kek 5", fake({ typeSure: 0.6, tags: [...tags] }), today)[0].type).toBe("expense");
});

it("does not glue two numbers into one amount", () => {
  for (const [text, sen] of [["beli iphone 15 4299", 429900], ["nasi lemak 2 12", 1200], ["kopi 2 9", 900], ["2 x teh ais 6", 600],
    ["baju 2 rm120", 12000], ["kopi 50 sen", 50]] as const)
    expect(one(text).amountSen, text).toBe(sen);
});

it("does not take minutes or people as money", () => {
  expect(one("gym 45 minit").amountSen).toBeNull();
  const tags = ["B-NAME", "B-AMOUNT", "O"] as const;
  expect(read("wayang 3 orang", fake({ tags: [...tags] }), today)[0]).toMatchObject({ type: "unsure", amountSen: null });
});

it("says so when it sees a date it cannot read", () => {
  const tags = ["B-NAME", "B-AMOUNT", "B-DATE", "I-DATE"] as const;
  expect(read("lunch 12 blue moon", fake({ tags: [...tags] }), today)[0]).toMatchObject({ date: null, dateUnclear: "blue moon" });
  expect(one("Lunch 12").dateUnclear).toBeNull();
});
