/** The whole journey: a message goes in, items ready to confirm come out. */

import { parseAmount } from "./amount";
import { parseDate } from "./date";
import type { Brain, Category, MsgType, Tag } from "./model";
import { splitItems } from "./split";
import { clean, tokenSpans, type Span } from "./tokens";

export const SURE_ENOUGH = 0.6;

export type Item = {
  type: MsgType | "unsure";
  amountSen: number | null;
  date: string | null;
  name: string;
  category: Category | null;
  raw: string;
  /** Date words it saw but could not turn into a date. The app must ask. */
  dateUnclear: string | null;
};

/** After a number, these mean it is a count: "45 minit", "3 orang". */
const COUNTS = new Set("minit minutes minute min jam hour hours hari day days orang org pax people kali times keping bungkus kotak cawan ekor ketul pcs biji malam nights kg km batang pasang helai".split(" "));
const CURRENCY = /^(rm|ringgit|hengget|sen)$/;

/**
 * The amount among the words marked AMOUNT. The brain sometimes marks two numbers
 * ("iphone 15 4299"), so take the one with RM next to it, otherwise the last.
 */
function pickAmount(text: string, words: (Span & { tag: Tag })[]): number | null {
  const found: { sen: number; currency: boolean }[] = [];
  for (let i = 0; i < words.length; i++) {
    if (!words[i].tag.endsWith("AMOUNT") || !/^\d/.test(words[i].token)) continue;
    const [next, after] = [words[i + 1]?.token ?? "", words[i + 2]?.token ?? ""];
    if (COUNTS.has(next) && !/^(ni|ini|tadi|lepas|depan)$/.test(after)) continue;
    const first = words[i - 1]?.token === "rm" ? i - 1 : i;
    let last = i;
    if (CURRENCY.test(next)) last = words[i + 3]?.token === "sen" && /^\d{1,2}$/.test(after) ? i + 3 : i + 1;
    else if (first < i && /^\d{3}$/.test(next) && /^\d{1,3}$/.test(words[i].token)) last = i + 1; // rm1 200
    const sen = parseAmount(text.slice(words[first].start, words[last].end));
    if (sen !== null) found.push({ sen, currency: first < i || last > i || words[i].token.endsWith("rm") });
    i = last;
  }
  return (found.find((f) => f.currency) ?? found.at(-1))?.sen ?? null;
}

/** An item plus what the brain saw, for the page that explains it. */
export type Detail = Item & { sure: number; guess: MsgType; words: (Span & { tag: Tag })[]; text: string };

export function readDetail(message: string, brain: Brain, today: string): Detail[] {
  return splitItems(message).map((raw) => {
    const text = clean(raw);
    const spans = tokenSpans(text);
    const { type: guess, typeSure: sure, category, tags } = brain.predict(spans.map((s) => s.token));
    const words = spans.map((s, i) => ({ ...s, tag: tags[i] }));

    /** The first unbroken run of words with this label, in the original spelling. */
    const part = (label: "DATE" | "NAME") => {
      const first = words.findIndex((w) => w.tag.endsWith(label));
      if (first < 0) return "";
      let last = first;
      while (words[last + 1]?.tag.endsWith(label)) last++;
      return text.slice(words[first].start, words[last].end);
    };

    const usesMoney = guess === "expense" || guess === "income" || guess === "bill";
    const happened = guess === "expense" || guess === "income";
    const amountSen = usesMoney ? pickAmount(text, words) : null;
    const dateWords = guess === "question" || guess === "diary" ? "" : part("DATE");
    const found = dateWords ? parseDate(dateWords, today, happened ? "past" : "future") : null;
    const dateUnclear = dateWords && !found ? dateWords : null;
    const name = guess === "diary" || guess === "question" ? text : part("NAME");

    const missing = !name || (happened && amountSen === null);
    return {
      type: sure < SURE_ENOUGH || missing ? "unsure" : guess,
      amountSen,
      date: found ?? (!dateUnclear && (happened || guess === "diary") ? today : null),
      dateUnclear,
      name,
      category: guess === "expense" ? category : null,
      raw, sure, guess, words, text,
    };
  });
}

export function read(message: string, brain: Brain, today: string): Item[] {
  return readDetail(message, brain, today).map(({ type, amountSen, date, dateUnclear, name, category, raw }) => ({
    type, amountSen, date, dateUnclear, name, category, raw,
  }));
}
