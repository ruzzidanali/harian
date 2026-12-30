import { expect, it } from "vitest";
import { formatSen, parseAmount } from "./amount";

it.each([
  ["12.50", 1250], ["rm12", 1200], ["RM 12", 1200], ["1.2k", 120000], ["1,200", 120000], ["1,200.50", 120050],
  ["12.5", 1250], ["12,50", 1250], ["12 ringgit", 1200], ["12rm", 1200], ["4k", 400000], ["1.25k", 125000],
  ["0.05", 5], ["1,000,000", 100000000], ["1.005k", 100500], ["8.29", 829],
  ["50 sen", 50], ["12 ringgit 50 sen", 1250], ["rm1 200", 120000],
])("%s", (text, sen) => expect(parseAmount(text)).toBe(sen));

it.each(["", "0", "rm", "lunch", "10am", "5/1", "1.200", "1,000,001", "12.345", "-5", "1.2.3", "15 4299", "2 12", "12 ringgit 50"])("%s is not an amount", (t) =>
  expect(parseAmount(t)).toBeNull());

it("shows sen as ringgit", () => {
  expect(formatSen(120050)).toBe("RM1,200.50");
  expect(formatSen(5)).toBe("RM0.05");
});
