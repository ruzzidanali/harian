import { expect, it } from "vitest";
import { splitItems } from "./split";

it.each([
  ["lunch 12, petrol 50", ["lunch 12", "petrol 50"]],
  ["lunch 12,petrol 50", ["lunch 12", "petrol 50"]],
  ["lunch 12 dan petrol 50", ["lunch 12", "petrol 50"]],
  ["lunch 12\ncall plumber esok", ["lunch 12", "call plumber esok"]],
  ["beli susu, roti dan telur 15", ["beli susu, roti dan telur 15"]],
  ["RM1,200 rent", ["RM1,200 rent"]],
  ["lunch 12 dan penat", ["lunch 12 dan penat"]],
  ["penat, stress", ["penat, stress"]],
  ["meeting 10am, 11am", ["meeting 10am, 11am"]],
  ["  \n ", []],
  ["tnb 85, due 5 jan", ["tnb 85, due 5 jan"]],
  ["lunch 12, 5 jan", ["lunch 12, 5 jan"]],
  ["beli 2 ayam, 3 ikan 15", ["beli 2 ayam, 3 ikan 15"]],
  ["lunch 12 semalam, petrol 50", ["lunch 12 semalam", "petrol 50"]],
  ["12 lunch, 50 petrol", ["12 lunch", "50 petrol"]],
  ["rm12 lunch, rm50 petrol", ["rm12 lunch", "rm50 petrol"]],
  ["tnb 85 due 5 jan, unifi 129 due 10 jan", ["tnb 85 due 5 jan", "unifi 129 due 10 jan"]],
])("%j", (text, items) => expect(splitItems(text)).toEqual(items));

it("keeps at most 10", () => expect(splitItems("a 1\n".repeat(30))).toHaveLength(10));
