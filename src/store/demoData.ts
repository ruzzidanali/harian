/** Three months in the life of someone who doesn't exist. The same every time, but always up to today. */
import type { Category } from "@/brain/model";
import { addDays, endOfMonth, startOfMonth } from "@/lib/days";
import type { ExportData } from "./types";

const DAILY: [string, Category, number, number, number][] = [
  // name, category, chance in 100 per day, from sen, to sen
  ["nasi lemak", "food", 45, 350, 900], ["lunch", "food", 70, 800, 1800], ["teh tarik", "food", 35, 200, 350], ["dinner", "food", 40, 1000, 3800],
  ["groceries", "food", 14, 4500, 18000], ["petrol", "transport", 16, 3000, 7000], ["parking", "transport", 22, 200, 800], ["tol", "transport", 20, 180, 920],
  ["grab", "transport", 9, 900, 3200], ["shopee", "shopping", 8, 1500, 12000], ["klinik", "health", 2, 4500, 9500], ["wayang", "fun", 4, 1800, 5200],
  ["badminton", "fun", 9, 1000, 2000], ["duit mak", "family", 3, 20000, 30000], ["derma", "other", 6, 500, 2000],
];
const DIARY = ["Kerja banyak, but got it all done.", "Hujan lebat all evening. Stayed in with a book.", "Badminton with the office gang. Kalah lagi.",
  "Balik kampung. Mak cooked rendang.", "Slow day. Fixed the leaking tap finally.", "Tried the new kopitiam. The kaya toast is worth it.", "Penat, tidur awal."];

export function demoData(today: string): ExportData {
  let seed = 20261230;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const data: ExportData = { money: [], bills: [], tasks: [], diary: [], messages: [] };
  const spend = (name: string, category: Category, amount_sen: number, date: string) =>
    data.money.push({ id: id(), direction: "out", amount_sen, name, category, date, bill_id: null, bill_due: null, message_id: null });

  for (let day = addDays(today, -91); day <= today; day = addDays(day, 1)) {
    for (const [name, category, chance, from, to] of DAILY)
      if (random() * 100 < chance) spend(name, category, Math.round((from + random() * (to - from)) / 10) * 10, day);
    const date = Number(day.slice(8));
    if (date === 25) data.money.push({ id: id(), direction: "in", amount_sen: 520000, name: "gaji", category: null, date: day, bill_id: null, bill_due: null, message_id: null });
    if (date === 12) data.money.push({ id: id(), direction: "in", amount_sen: 60000, name: "freelance", category: null, date: day, bill_id: null, bill_due: null, message_id: null });
    if (date === 1) spend("sewa rumah", "home", 95000, day);
    if (date === 8) spend("tnb", "home", 9000 + Math.round(random() * 400) * 10, day);
    if (date === 15) spend("unifi", "home", 12900, day);
    if (day < today && random() < 0.45) data.diary.push({ id: id(), date: day, text: DIARY[Math.floor(random() * DIARY.length)], message_id: null });
  }
  if (!data.money.some((m) => m.date === today)) spend("lunch", "food", 1250, today);

  const bill = (name: string, amount_sen: number | null, next_due: string, repeats: "once" | "monthly") =>
    data.bills.push({ id: id(), name, amount_sen, next_due, due_day: Number(next_due.slice(8)), repeats, active: true, message_id: null });
  bill("Unifi", 12900, addDays(today, 1), "monthly");
  bill("TNB", null, addDays(today, 4), "monthly");
  bill("Sewa rumah", 95000, addDays(endOfMonth(startOfMonth(today)), 1), "monthly");
  bill("Road tax", 9000, addDays(today, 23), "once");
  const task = (title: string, due_date: string | null, done = false) =>
    data.tasks.push({ id: id(), title, due_date, done_at: done ? `${addDays(today, -1)}T04:00:00Z` : null, message_id: null });
  task("call plumber", today);
  task("renew passport", addDays(today, 6));
  task("beli hadiah mak", addDays(today, 2));
  task("baca buku", null);
  task("hantar baju dobi", addDays(today, -1), true);
  return data;
}
