/**
 * Runs the trained brain. This is the same network as ml/model.py, written out
 * by hand so the app needs no AI library and messages never leave the phone.
 */

export const TYPES = ["expense", "income", "bill", "task", "diary", "question"] as const;
export const CATEGORIES = ["food", "transport", "shopping", "home", "health", "fun", "family", "other"] as const;
export const TAGS = ["O", "B-AMOUNT", "I-AMOUNT", "B-DATE", "I-DATE", "B-NAME", "I-NAME"] as const;
export type MsgType = (typeof TYPES)[number];
export type Category = (typeof CATEGORIES)[number];
export type Tag = (typeof TAGS)[number];

export type Guess = { type: MsgType; typeSure: number; category: Category; tags: Tag[] };
export interface Brain {
  version: string;
  predict(tokens: string[]): Guess;
}

export type ModelInfo = {
  version: string;
  types: string[];
  categories: string[];
  tags: string[];
  blocks: { name: string; shape: number[]; start: number; length: number }[];
};

const BUCKETS = 8192;
const MAX_PIECES = 60;
const PIECE = 64;
const WIDTH = 96;

const SHAPES: Record<string, number[]> = {
  "pieces.weight": [BUCKETS, PIECE],
  "widen.weight": [WIDTH, PIECE],
  "widen.bias": [WIDTH],
  "look1.weight": [WIDTH, WIDTH, 3],
  "look1.bias": [WIDTH],
  "look2.weight": [WIDTH, WIDTH, 3],
  "look2.bias": [WIDTH],
  "tag_head.weight": [TAGS.length, WIDTH],
  "tag_head.bias": [TAGS.length],
  "type_head.weight": [TYPES.length, WIDTH],
  "type_head.bias": [TYPES.length],
  "category_head.weight": [CATEGORIES.length, WIDTH],
  "category_head.bias": [CATEGORIES.length],
};

const utf8 = new TextEncoder();

export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of utf8.encode(text)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return h;
}

/** Same pieces as features() in ml/model.py. Array.from counts letters the way Python does. */
export function features(token: string): number[] {
  const letters = Array.from(token);
  let pieces: string[];
  if (/^[0-9]/.test(token)) {
    const digits = token.replace(/[^0-9]/g, "");
    pieces = [
      "#num",
      `#shape:${token.replace(/[0-9]/g, "0")}`,
      `#digits:${digits.length}`,
      `#end:${letters.filter((c) => /\p{L}/u.test(c)).join("")}`,
    ];
    if (token === digits) pieces.push(digits.length < 3 && Number(digits) <= 31 ? "#dayish" : "#big");
  } else {
    const word = ["<", ...letters.slice(0, 20), ">"];
    pieces = ["#word:" + word.join("")];
    for (const size of [2, 3, 4])
      for (let i = 0; i + size <= word.length; i++) pieces.push(word.slice(i, i + size).join(""));
  }
  return pieces.slice(0, MAX_PIECES).map((p) => 1 + (fnv1a(p) % (BUCKETS - 1)));
}

/** Reads one 2-byte number. */
function half(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const power = (bits >> 10) & 31;
  const rest = bits & 1023;
  if (power === 0) return sign * rest * 2 ** -24;
  if (power === 31) return NaN;
  return sign * (1 + rest / 1024) * 2 ** (power - 15);
}

/** output = weight x input + bias */
function layer(weight: Float32Array, bias: Float32Array, input: Float32Array): Float32Array {
  const out = new Float32Array(bias.length);
  for (let o = 0; o < out.length; o++) {
    let sum = bias[o];
    for (let i = 0, w = o * input.length; i < input.length; i++, w++) sum += weight[w] * input[i];
    out[o] = sum;
  }
  return out;
}

const biggest = (scores: Float32Array) => scores.indexOf(Math.max(...scores));

export function makeBrain(info: ModelInfo, file: ArrayBuffer): Brain & { typeScores(tokens: string[]): number[] } {
  const same = (a: readonly string[], b: string[]) => a.join() === b?.join();
  if (!same(TYPES, info.types) || !same(CATEGORIES, info.categories) || !same(TAGS, info.tags))
    throw new Error("This model was made for a different version of the app.");

  const view = new DataView(file);
  const block: Record<string, Float32Array> = {};
  for (const [name, shape] of Object.entries(SHAPES)) {
    const size = shape.reduce((a, b) => a * b);
    const place = info.blocks.find((b) => b.name === name);
    if (!place || place.shape.join() !== shape.join() || (place.start + size) * 2 > file.byteLength)
      throw new Error("The model file is damaged or incomplete.");
    const values = new Float32Array(size);
    for (let i = 0; i < size; i++) values[i] = half(view.getUint16((place.start + i) * 2, true));
    if (values.some(Number.isNaN)) throw new Error("The model file is damaged or incomplete.");
    block[name] = values;
  }

  /** Each word looks at itself and one neighbour on each side. */
  function look(x: Float32Array[], name: "look1" | "look2"): Float32Array[] {
    const weight = block[`${name}.weight`];
    const bias = block[`${name}.bias`];
    return x.map((own, at) => {
      const out = new Float32Array(WIDTH);
      for (let o = 0; o < WIDTH; o++) {
        let sum = bias[o];
        for (let side = 0; side < 3; side++) {
          const near = x[at + side - 1];
          if (near) for (let i = 0; i < WIDTH; i++) sum += weight[(o * WIDTH + i) * 3 + side] * near[i];
        }
        out[o] = own[o] + Math.max(0, sum);
      }
      return out;
    });
  }

  function run(tokens: string[]) {
    let x: Float32Array[] = tokens.map((token) => {
      const ids = features(token);
      const mean = new Float32Array(PIECE);
      for (const id of ids)
        for (let i = 0; i < PIECE; i++) mean[i] += block["pieces.weight"][id * PIECE + i] / ids.length;
      return layer(block["widen.weight"], block["widen.bias"], mean).map((v) => Math.max(0, v));
    });
    x = look(look(x, "look1"), "look2");
    const whole = new Float32Array(WIDTH);
    for (let i = 0; i < WIDTH; i++) whole[i] = Math.max(...x.map((word) => word[i]));
    return {
      type: layer(block["type_head.weight"], block["type_head.bias"], whole),
      category: layer(block["category_head.weight"], block["category_head.bias"], whole),
      tags: x.map((word) => layer(block["tag_head.weight"], block["tag_head.bias"], word)),
    };
  }

  return {
    version: info.version,
    typeScores: (tokens) => [...run(tokens).type],
    predict(tokens) {
      if (tokens.length === 0) return { type: "diary", typeSure: 0, category: "other", tags: [] };
      const scores = run(tokens);
      const top = Math.max(...scores.type);
      const typeSure = 1 / scores.type.reduce((sum, v) => sum + Math.exp(v - top), 0);
      return {
        type: TYPES[biggest(scores.type)],
        typeSure,
        category: CATEGORIES[biggest(scores.category)],
        tags: scores.tags.map((t) => TAGS[biggest(t)]),
      };
    },
  };
}

/** url without an ending, such as "/model/v1" */
export async function loadBrain(url: string): Promise<Brain> {
  const [info, file] = await Promise.all([fetch(`${url}.json`), fetch(`${url}.bin`)]);
  if (!info.ok || !file.ok) throw new Error("The model could not be downloaded.");
  return makeBrain(await info.json(), await file.arrayBuffer());
}
