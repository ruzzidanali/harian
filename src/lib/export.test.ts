import { strFromU8, unzipSync } from "fflate";
import { expect, it } from "vitest";
import { demoData } from "@/store/demoData";
import { exportZip, toCsv } from "./export";

it("writes safe spreadsheets", () => {
  expect(toCsv(["a", "b"], [["=HYPERLINK(1)", 'say "hi", ok'], [-5, null]])).toBe("\uFEFFa,b\r\n'=HYPERLINK(1),\"say \"\"hi\"\", ok\"\r\n-5,\r\n");
});
it("contains everything", () => {
  const data = demoData("2026-12-30");
  const files = unzipSync(exportZip(data));
  expect(Object.keys(files)).toEqual(["money.csv", "bills.csv", "tasks.csv", "diary.csv", "everything.json"]);
  expect(strFromU8(files["money.csv"]).trim().split("\r\n")).toHaveLength(data.money.length + 1);
  expect(JSON.parse(strFromU8(files["everything.json"]))).toEqual(data);
});
it("makes the same demo every time, never in the future", () => {
  const d = demoData("2026-12-30");
  expect(demoData("2026-12-30")).toEqual(d);
  expect(d.money.length).toBeGreaterThan(150);
  expect(d.money.every((m) => m.date <= "2026-12-30" && Number.isInteger(m.amount_sen) && m.amount_sen > 0)).toBe(true);
});
