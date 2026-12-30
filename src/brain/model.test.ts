import { readFileSync, statSync } from "node:fs";
import { expect, it } from "vitest";
import { fnv1a, makeBrain } from "./model";
import { testBrain, testFiles } from "./testBrain";
import { splitTokens } from "./tokens";

const read = (name: string) => JSON.parse(readFileSync(`ml/data/${name}`, "utf8"));
const brain = testBrain();

it("splits words exactly like Python", () => {
  const rows = read("tokens_fixture.json");
  expect(rows).toHaveLength(50);
  for (const row of rows) expect(splitTokens(row.text), row.text).toEqual(row.tokens);
});

it("hashes like Python", () => expect(fnv1a("a")).toBe(0xe40c292c));

it("gives the same answers as PyTorch on 200 messages", () => {
  const rows = read("examples_fixture.json");
  expect(rows).toHaveLength(200);
  for (const row of rows) {
    const guess = brain.predict(row.tokens);
    expect(guess.type).toBe(row.type);
    expect(guess.category).toBe(row.category);
    expect(guess.tags).toEqual(row.tags);
    expect(Math.abs(guess.typeSure - row.sure)).toBeLessThan(0.01);
    brain.typeScores(row.tokens).forEach((v, i) => expect(Math.abs(v - row.typeScores[i])).toBeLessThan(0.01));
  }
});

it("copes with empty text, emoji and very long words", () => {
  for (const text of ["", "😀😀", "a".repeat(400), "ß İ 午餐 ١٢"]) expect(() => brain.predict(splitTokens(text))).not.toThrow();
  expect(brain.predict([]).typeSure).toBe(0);
});

it("refuses a damaged file", () => {
  const { info, bin } = testFiles();
  expect(() => makeBrain(info, bin.slice(0, 1000))).toThrow("damaged");
  expect(() => makeBrain({ ...info, types: ["x"] }, bin)).toThrow("different version");
});

it("is small and quick", () => {
  expect(statSync("public/model/v1.bin").size).toBeLessThan(1_500_000);
  const tokens = splitTokens("bayar bil elektrik 134.50 sebelum 15 jan nanti");
  brain.predict(tokens);
  const start = performance.now();
  for (let i = 0; i < 20; i++) brain.predict(tokens);
  expect((performance.now() - start) / 20).toBeLessThan(20);
});
