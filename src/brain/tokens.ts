/** Splits a message into words for the model. Must match ml/tokens.py exactly. */

export const MAX_TOKENS = 32;

const TOKEN = /rm(?=[0-9])|[0-9]+(?:[.,/:\-][0-9]+)*[a-z]*|[\p{L}]+(?:['’\-&][\p{L}]+)*|\?/giu;

/** Each word with its place in the cleaned text, so the original spelling can be shown again. */
export type Span = { token: string; start: number; end: number };

export const clean = (text: string) => text.normalize("NFKC");

export function tokenSpans(cleaned: string): Span[] {
  return [...cleaned.matchAll(TOKEN)]
    .slice(0, MAX_TOKENS)
    .map((m) => ({ token: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length }));
}

export function splitTokens(text: string): string[] {
  return tokenSpans(clean(text)).map((s) => s.token);
}
