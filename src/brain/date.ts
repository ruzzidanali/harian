/** Turns "esok", "5 jan" or "next friday" into a date such as 2027-01-05. */

const DAY = 86_400_000;
const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (from: string, days: number) => iso(new Date(at(from).getTime() + days * DAY));

const list = (text: string) =>
  Object.fromEntries(text.split("|").flatMap((words, i) => words.split(" ").map((w) => [w, i]))) as Record<string, number>;

const WEEKDAYS = list("ahad sunday sun|isnin monday mon|selasa tuesday tue tues|rabu wednesday wed|khamis thursday thu thurs|jumaat friday fri|sabtu saturday sat");
const MONTHS = list("jan januari january|feb februari february|mac mar march|apr april|mei may|jun june|jul julai july|ogos aug august|sep sept september|okt oct oktober october|nov november|dis dec disember december");
const NEAR: Record<string, number> = {
  "hari ni": 0, "hari ini": 0, harini: 0, "hr ni": 0, today: 0, tdy: 0, tonight: 0, "malam ni": 0, "mlm ni": 0,
  "tadi pagi": 0, "pagi tadi": 0, "petang tadi": 0, tadi: 0, esok: 1, esk: 1, tomorrow: 1, tmr: 1, tmrw: 1, lusa: 2,
  semalam: -1, smlm: -1, yesterday: -1, ytd: -1, "last night": -1, "malam tadi": -1, kelmarin: -2,
  "next week": 7, "minggu depan": 7, "last week": -7, "minggu lepas": -7,
};

const own = (names: Record<string, number>, word: string) => (Object.hasOwn(names, word) ? names[word] : undefined);

/** True when b is a with one letter wrong, missing or extra. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

function find(word: string, names: Record<string, number>): number | undefined {
  if (Object.hasOwn(names, word)) return names[word];
  const near = word.length >= 5 ? Object.keys(names).find((n) => n.length >= 5 && oneSlip(word, n)) : undefined;
  return near === undefined ? undefined : names[near];
}

/** The date, or the last day of that month if the month is too short. month is 0 to 11 and may overflow. */
function make(year: number, month: number, day: number): string {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(year, month, Math.min(day, last))));
}

/** look says which way to search when the words could mean either, e.g. "friday" or "5 jan". */
export function parseDate(text: string, today: string, look: "past" | "future" = "future"): string | null {
  const t = text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}/\-. ]/gu, " ").replace(/\s+/g, " ").trim();
  const now = at(today);
  const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()];
  const back = look === "past";

  // near words: "esok", "esok pagi"
  const near = own(NEAR, t) ?? own(NEAR, t.replace(/ (pagi|petang|malam|morning|night|tengah hari)$/, "")) ?? find(t, { tomorrow: 1, yesterday: -1, semalam: -1 });
  if (near !== undefined) return plus(today, near);

  let m = t.match(/^(\d{1,2}) (?:hari|days?) (?:lepas|lalu|ago)$/);
  if (m) return plus(today, -Number(m[1]));
  m = t.match(/^(\d{1,3}) (hari|minggu|bulan) lagi$/) ?? t.match(/^(?:in|dalam) (\d{1,3}) (hari|minggu|bulan|day|week|month)s?$/);
  if (m) {
    const n = Number(m[1]);
    if (/bulan|month/.test(m[2])) return make(year, month + n, now.getUTCDate());
    return plus(today, /minggu|week/.test(m[2]) ? n * 7 : n);
  }
  m = t.match(/^(\d{1,2}) ?(?:hb|th|st|nd|rd)? (?:(bulan depan|next month)|bulan ni|bulan ini|this month)$/); // 5hb bulan depan
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 31 ? make(year, month + (m[2] ? 1 : 0), Number(m[1])) : null;
  if (/^(hujung bulan|akhir bulan|end of (the )?month)( ni)?$/.test(t)) return make(year, month, 31);
  if (/^(bulan depan|next month)$/.test(t)) return make(year, month + 1, now.getUTCDate());
  if (/^(bulan lepas|last month)$/.test(t)) return make(year, month - 1, now.getUTCDate());
  const isSunday = now.getUTCDay() === 0;
  if (/^((this )?weekend|weekend ni|hujung minggu( ni| ini)?)$/.test(t)) return isSunday ? today : plus(today, 6 - now.getUTCDay());
  if (/^(last weekend|weekend lepas|hujung minggu lepas)$/.test(t)) return plus(today, -now.getUTCDay() - (isSunday ? 8 : 1));

  // 5/1, 5/1/2027, 5-1-27
  m = t.match(/^(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{4}|\d{2}))?$/);
  if (m) {
    const [d, mo] = [Number(m[1]), Number(m[2])];
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    return m[3] ? make(Number(m[3].length === 2 ? `20${m[3]}` : m[3]), mo - 1, d) : nearestYear(mo - 1, d);
  }

  // 5 jan, 5jan, jan 5, 5hb januari
  const words = t.replace(/(\d)(\p{L})/gu, "$1 $2").split(" ").filter((w) => !/^(hb|hari|on|st|nd|rd|th|bulan)$/.test(w));
  const numbers = words.filter((w) => /^\d{1,2}$/.test(w)).map(Number);
  const names = words.filter((w) => /^\p{L}+$/u.test(w));
  const nextWeek = t.match(/^(?:hari )?(\p{L}+) (?:minggu depan|next week)$/u); // isnin minggu depan
  if (nextWeek) return find(nextWeek[1], WEEKDAYS) === undefined ? null : parseDate(`next ${nextWeek[1]}`, today);
  if (numbers.length + names.length !== words.length) return null;
  if (numbers.length === 1) {
    const day = numbers[0];
    if (day < 1 || day > 31 || names.length > 1) return null;
    if (names.length === 1) {
      const mo = find(names[0], MONTHS);
      return mo === undefined ? null : nearestYear(mo, day);
    }
    const here = make(year, month, day);
    if (back) return here <= today ? here : make(year, month - 1, day);
    return here >= today ? here : make(year, month + 1, day);
  }

  // friday, next friday, jumaat depan, last monday
  if (numbers.length === 0 && names.length >= 1 && names.length <= 2) {
    const target = names.map((w) => find(w, WEEKDAYS)).find((v) => v !== undefined);
    if (target === undefined) return null;
    const other = names.length === 2 ? names.find((w) => find(w, WEEKDAYS) === undefined) : undefined;
    const monday = plus(today, -((now.getUTCDay() + 6) % 7)); // weeks start on Monday
    const inWeek = (target + 6) % 7;
    if (other && /^(next|depan)$/.test(other)) return plus(monday, 7 + inWeek);
    if (other === "last") return plus(monday, -7 + inWeek);
    const ahead = (target - now.getUTCDay() + 7) % 7 || 7;
    if (other === "lepas") return plus(today, ahead - 7 || -7);
    if (back && !other) return plus(today, ahead - 7); // "monday" on a Monday is today
    return !other || /^(ni|ini|this)$/.test(other) ? plus(today, ahead) : null;
  }
  return null;

  function nearestYear(mo: number, day: number): string {
    const here = make(year, mo, day);
    if (back) return here <= today ? here : make(year - 1, mo, day);
    return here >= today ? here : make(year + 1, mo, day);
  }
}

/** Today in Malaysia, wherever the phone is. */
export const todayInMalaysia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date());
