/**
 * Answers a fixed set of questions with real sums. No AI here.
 * Every word must be understood. If one isn't, it says so instead of answering a different question.
 */
import { formatSen } from "@/brain/amount";
import type { Category } from "@/brain/model";
import type { MoneyRow, Store } from "@/store/types";
import { addDays, addMonths, endOfMonth, startOfMonth, startOfWeek } from "./days";
import { totals } from "./totals";

export const EXAMPLES = ["food this month", "berapa petrol minggu ni", "bills due this week", "tasks today"];
export type Answer = { text: string; list?: string[] } | { examples: string[] };
type Range = { from: string; to: string; name: string };

const TOPICS: [Category, RegExp][] = [
  ["food", /\b(food|makan|makanan)\b/g], ["transport", /\b(transport|transportation|pengangkutan)\b/g], ["shopping", /\bshopping\b/g],
  ["home", /\b(home|rumah)\b/g], ["health", /\b(health|kesihatan)\b/g], ["fun", /\b(fun|hiburan|entertainment)\b/g],
  ["family", /\b(family|keluarga)\b/g], ["other", /\b(others?|lain lain)\b/g],
];
const MONTHS = ["jan(?:uary|uari)?", "feb(?:ruary|ruari)?", "mac|mar(?:ch)?", "apr(?:il)?", "mei|may", "jun(?:e)?", "jul(?:y|ai)?", "ogos|aug(?:ust)?",
  "sep(?:t|tember)?", "okt(?:ober)?|oct(?:ober)?", "nov(?:ember)?", "dis(?:ember)?|dec(?:ember)?"];
/** Words that don't change what is being asked. */
const FILLER = /\b(what's|i'm|i|me|my|we|aku|saya|kita|did|do|does|have|has|had|is|are|was|were|the|a|an|of|on|for|to|in|at|and|dan|pada|untuk|utk|dekat|kat|dah|dh|sudah|ada|yang|yg|tu|so|far|please|pls|tolong|show|tunjuk|list|senarai|give|tell|all|semua|any|whats|what|apa|when|bila|bulanan|duit|money|ringgit|rm|much|many|banyak|how|berapa|brp|brape|total|jumlah|spend|spent|spending|belanja|expenses?|perbelanjaan|keluar|guna|habis|use|used|pay|paid|bayar|cost|out)\b/g;

function takeRange(t: string, today: string): { rest: string; range: Range | null } {
  const [day, week, month, year] = [(n: number) => addDays(today, n), startOfWeek(today), startOfMonth(today), Number(today.slice(0, 4))];
  const wholeMonth = (first: string, name: string): Range => ({ from: first, to: endOfMonth(first), name });
  const wholeYear = (y: number, name: string): Range => ({ from: `${y}-01-01`, to: `${y}-12-31`, name });
  const known: [RegExp, () => Range][] = [
    [/\b(last month|bulan (lepas|lalu))\b/, () => wholeMonth(addMonths(month, -1), "last month")],
    [/\b(next month|bulan depan)\b/, () => wholeMonth(addMonths(month, 1), "next month")],
    [/\b(this month|bulan (ni|ini))\b/, () => wholeMonth(month, "this month")],
    [/\b(last week|minggu (lepas|lalu))\b/, () => ({ from: addDays(week, -7), to: addDays(week, -1), name: "last week" })],
    [/\b(next week|minggu depan)\b/, () => ({ from: addDays(week, 7), to: addDays(week, 13), name: "next week" })],
    [/\b(this week|minggu (ni|ini))\b/, () => ({ from: week, to: addDays(week, 6), name: "this week" })],
    [/\b(last year|tahun (lepas|lalu))\b/, () => wholeYear(year - 1, "last year")],
    [/\b(this year|tahun (ni|ini))\b/, () => wholeYear(year, "this year")],
    [/\b(yesterday|semalam)\b/, () => ({ from: day(-1), to: day(-1), name: "yesterday" })],
    [/\b(tomorrow|esok)\b/, () => ({ from: day(1), to: day(1), name: "tomorrow" })],
    [/\b(today|hari (ni|ini)|harini|tonight|malam ni)\b/, () => ({ from: today, to: today, name: "today" })],
    ...MONTHS.map((names, i): [RegExp, () => Range] => [new RegExp(`\\b(?:bulan )?(?:${names})\\b`), () => {
      const first = `${year}-${String(i + 1).padStart(2, "0")}-01`;
      const start = first > today ? addMonths(first, -12) : first; // the latest one that has begun
      return wholeMonth(start, `in ${new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${start}T00:00:00Z`))}`);
    }]),
  ];
  for (const [words, make] of known) if (words.test(t)) return { rest: t.replace(words, " "), range: make() };
  return { rest: t, range: null };
}

/** "food yesterday": a topic and a time but no number. Used only when the model isn't sure. */
export function looksLikeQuestion(text: string): boolean {
  const { rest, range } = takeRange(text.toLowerCase(), "2027-01-01"); // the date makes no difference here
  return range !== null && !/\d/.test(text) && TOPICS.some(([, pattern]) => rest.search(pattern) >= 0);
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const words = (t: string) => t.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
/** True when every word asked for is in the name. */
const named = (name: string, want: string[]) => { const has = new Set(words(name)); return want.every((w) => has.has(w)); };

export async function answer(question: string, store: Store, today: string): Promise<Answer> {
  const dontKnow: Answer = { examples: EXAMPLES };
  let { rest: t, range } = takeRange(question.normalize("NFKC").toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}'& ]/gu, " ").replace(/\s+/g, " "), today);
  /** Removes words we understand, and says if there were any. */
  const take = (pattern: RegExp) => { const before = t; t = t.replace(pattern, " "); return t !== before; };
  /** What is left over once everything understood is gone. */
  const left = () => words(t.replace(FILLER, " "));
  // Part of a time we don't know, such as "last 3 months" or "last monday".
  const strangeTime = (rest: string[]) =>
    rest.some((w) => /^(\d+|last|next|this|lepas|depan|lalu|ago|since|sejak|until|months?|weeks?|days?|years?|bulan|minggu|hari|tahun|weekend|(mon|tues|wednes|thurs|fri|satur|sun)day|isnin|selasa|rabu|khamis|jumaat|sabtu|ahad)$/.test(w));

  if (take(/\b(bil|bills?|due)\b/g)) {
    const wasPaid = /\b(did i pay|have i paid|i paid|paid|dah bayar)\b/.test(t) && !/\b(not|un|belum)\b/.test(t);
    const onlyLate = take(/\b(overdue|late|lambat|tertunggak)\b/g);
    take(/\b(unpaid|not|belum|still|lagi|owe|left|tinggal)\b/g);
    const want = left();
    if (strangeTime(want)) return dontKnow;
    if (wasPaid) {
      const r = range ?? takeRange("this month", today).range!;
      const rows = (await store.money(r.from, r.to)).filter((m) => m.bill_id && named(m.name, want));
      return rows.length ? { text: `${formatSen(totals(rows).outSen)} paid for ${count(rows.length, "bill")} ${r.name}.`, list: rows.map((m) => `${m.name}, ${formatSen(m.amount_sen)}`) }
        : { text: `No bills paid with the Pay button ${r.name}.` };
    }
    const bills = (await store.bills()).filter((b) => named(b.name, want) && (!onlyLate || (b.next_due !== null && b.next_due < today)) &&
      // Late bills count for any time ahead, because they still have to be paid.
      (!range || (b.next_due !== null && b.next_due <= range.to && (b.next_due >= range.from || (range.to >= today && b.next_due < today)))));
    const about = `${onlyLate ? "late " : ""}${want.length ? `“${want.join(" ")}” ` : ""}bill`;
    if (!bills.length) return { text: `No ${about}s${range ? ` due ${range.name}` : " to pay"}.` };
    return {
      text: `${count(bills.length, about)}${range ? ` due ${range.name}` : " to pay"}, ${formatSen(bills.reduce((n, b) => n + (b.amount_sen ?? 0), 0))}${bills.some((b) => b.amount_sen === null) ? " plus some without an amount" : ""}.`,
      list: bills.map((b) => `${b.name}${b.amount_sen ? `, ${formatSen(b.amount_sen)}` : ""}${b.next_due ? `, ${b.next_due < today ? "late since" : "due"} ${short(b.next_due)}` : ""}`),
    };
  }
  if (take(/\b(tasks?|to ?do list|todo|kena buat|need to do|have to do|plan|tugasan)\b/g)) {
    if (left().length) return dontKnow;
    const tasks = (await store.tasks()).filter((x) => !x.done_at && (!range || (x.due_date !== null && x.due_date <= range.to && (x.due_date >= range.from || (range.to >= today && x.due_date < today)))));
    if (!tasks.length) return { text: range ? `Nothing to do ${range.name}.` : "Nothing left to do." };
    return { text: `${count(tasks.length, "thing")} to do${range ? ` ${range.name}` : ""}.`, list: tasks.map((x) => x.title) };
  }
  if (take(/\bwhat did i do\b|\bapa (?:yang |yg )?(?:aku|saya) buat\b|\bdiary\b|\bdiari\b/g)) {
    if (left().length) return dontKnow;
    const r = range ?? takeRange("this month", today).range!;
    const days = await store.diary(r.from, r.to);
    return days.length ? { text: `Your diary ${r.name}:`, list: days.map((d) => d.text) } : { text: `Nothing written ${r.name}.` };
  }

  const r = range ?? takeRange("this month", today).range!;
  if (take(/\b(income|earn|earned|pendapatan|masuk|came in)\b/g) || /\b(gaji|salary)\b/.test(t)) {
    const want = left();
    if (strangeTime(want)) return dontKnow;
    const rows = (await store.money(r.from, r.to)).filter((m) => m.direction === "in" && named(m.name, want));
    return { text: `${formatSen(totals(rows).inSen)} came in${want.length ? ` from “${want.join(" ")}”` : ""} ${r.name}.` };
  }
  if (take(/\b(balance|baki|left|tinggal)\b/g)) {
    if (left().length) return dontKnow;
    const { inSen, outSen } = totals(await store.money(r.from, r.to));
    return { text: `${formatSen(inSen)} in and ${formatSen(outSen)} out ${r.name}. That leaves ${inSen < outSen ? "-" : ""}${formatSen(Math.abs(inSen - outSen))}.` };
  }

  const asked = FILLER.test(t) || range !== null;
  FILLER.lastIndex = 0;
  const topics = TOPICS.filter(([, pattern]) => take(pattern)).map(([c]) => c);
  const want = left();
  if (strangeTime(want) || (topics.length > 0 && want.length > 0)) return dontKnow; // "food and petrol" mixes two kinds of question
  if (!topics.length && !want.length && !asked) return dontKnow;
  const rows = await store.money(r.from, r.to);
  if (topics.length) {
    const { byCategory } = totals(rows);
    return { text: `${formatSen(topics.reduce((n, c) => n + byCategory[c], 0))} on ${topics.join(" and ")} ${r.name}.` };
  }
  if (want.length) {
    if (!asked) return dontKnow;
    const found: MoneyRow[] = rows.filter((m) => m.direction === "out" && named(m.name, want));
    return { text: found.length ? `${formatSen(totals(found).outSen)} on “${want.join(" ")}” ${r.name}, ${count(found.length, "time")}.` : `Nothing called “${want.join(" ")}” ${r.name}.` };
  }
  return { text: `${formatSen(totals(rows).outSen)} spent ${r.name}.` };
}

const short = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
