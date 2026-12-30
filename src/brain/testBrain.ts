import { readFileSync } from "node:fs";
import { makeBrain } from "./model";

/** For tests: loads the model from disk. */
export function testFiles() {
  const file = readFileSync("public/model/v1.bin");
  return {
    info: JSON.parse(readFileSync("public/model/v1.json", "utf8")),
    bin: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
  };
}
export const testBrain = () => makeBrain(testFiles().info, testFiles().bin);
