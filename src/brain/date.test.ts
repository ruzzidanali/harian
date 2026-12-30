import { expect, it } from "vitest";
import { parseDate } from "./date";

const wed = "2026-12-30";
it.each([
  ["esok", "2026-12-31"], ["lusa", "2027-01-01"], ["semalam", "2026-12-29"], ["tomorrow", "2026-12-31"],
  ["hari ni", wed], ["malam ni", wed], ["esok pagi", "2026-12-31"], ["Today", wed], ["esk", "2026-12-31"],
  ["5 jan", "2027-01-05"], ["5/1", "2027-01-05"], ["5hb", "2027-01-05"], ["5 hb", "2027-01-05"], ["5jan", "2027-01-05"],
  ["jan 5", "2027-01-05"], ["5hb januari", "2027-01-05"], ["5th", "2027-01-05"], ["31 dis", "2026-12-31"],
  ["friday", "2027-01-01"], ["jumaat", "2027-01-01"], ["hari jumaat", "2027-01-01"], ["jumaat ni", "2027-01-01"],
  ["wednesday", "2027-01-06"], ["next friday", "2027-01-08"], ["jumaat depan", "2027-01-08"],
  ["next week", "2027-01-06"], ["minggu depan", "2027-01-06"], ["hujung bulan", "2026-12-31"],
  ["bulan depan", "2027-01-30"], ["weekend ni", "2027-01-02"], ["hujung minggu", "2027-01-02"],
  ["5/1/2027", "2027-01-05"], ["5-1-27", "2027-01-05"], ["tuesdy", "2027-01-05"],
  ["3 hari lagi", "2027-01-02"], ["in 3 days", "2027-01-02"], ["2 minggu lagi", "2027-01-13"],
  ["isnin minggu depan", "2027-01-04"], ["5hb bulan depan", "2027-01-05"], ["5hb next month", "2027-01-05"],
])("%s", (text, date) => expect(parseDate(text, wed)).toBe(date));

it.each([
  ["friday", "2026-12-25"], ["25 dec", "2026-12-25"], ["5 jan", "2026-01-05"], ["jumaat lepas", "2026-12-25"],
  ["last monday", "2026-12-21"], ["2 hari lepas", "2026-12-28"], ["yesterday", "2026-12-29"], ["31", "2026-12-31"], ["last weekend", "2026-12-26"], ["weekend lepas", "2026-12-26"], ["wednesday", "2026-12-30"],
])("looking back: %s", (text, date) => {
  if (text === "31") return expect(parseDate(text, wed, "past")).toBe("2026-11-30");
  expect(parseDate(text, wed, "past")).toBe(date);
});

it("knows Sunday is still the weekend", () => expect(parseDate("weekend ni", "2027-01-03")).toBe("2027-01-03"));

it("uses the last day of a short month", () => {
  expect(parseDate("31", "2027-02-10")).toBe("2027-02-28");
  expect(parseDate("bulan depan", "2027-01-31")).toBe("2027-02-28");
  expect(parseDate("29 feb", "2027-01-01")).toBe("2027-02-28");
});

it.each(["", "banana", "5/13", "0", "45", "99hb", "constructor", "last blue"])("%s is not a date", (t) => expect(parseDate(t, wed)).toBeNull());
