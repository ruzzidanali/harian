/** Cuts one message into separate items: "lunch 12, petrol 50" is two. */

export const MAX_ITEMS = 10;

// A comma inside 1,200 is not a break.
const BREAK = /(,(?!\d{3}(?!\d))|\s\+\s|\s(?:dan|and)\s)/i;

const NUMBER = /(?<![\p{L}\d.,/:])(rm\s*)?(\d[\d.,]*k?)(\s*(?:rm|ringgit|hengget|sen))?(?![\p{L}\d/:])/giu;
// Words that can follow an amount: "lunch 12 semalam", "12 for lunch".
const AFTER = /^\s*(?:$|[^\s\p{L}\d]|(?:semalam|smlm|yesterday|today|tadi|hari ni|hari ini|harini|last|on|for|untuk|due|sebelum|before|by|every|setiap|tiap|cash|card|qr|tng|je|lah|la|dekat|kat|at|pagi|petang|malam)(?!\p{L}))/iu;
// "due 5" and "5 jan" are dates.
const DATE_BEFORE = /(?:due|by|on|sebelum|before)\s*$/i;
const DATE_AFTER = /^\s*(?:hb|jan|feb|ma[cry]|apr|mei|jun|jul|ogos|aug|sep|okt|oct|nov|dis|dec)/i;

type Money = "none" | "after the name" | "before the name";

/** Does this piece have its own amount, and where? In "beli 2 ayam" the 2 is not money. */
function money(piece: string): Money {
  const found = [...piece.matchAll(NUMBER)];
  for (const m of found) {
    const before = piece.slice(0, m.index);
    const after = piece.slice(m.index + m[0].length);
    if (!/\p{L}/u.test(before + after)) continue; // a number alone is not an item
    if (m[1] || m[3] || /\.\d/.test(m[2])) return "after the name";
    if (DATE_BEFORE.test(before) || DATE_AFTER.test(after)) continue;
    if (AFTER.test(after)) return "after the name";
  }
  return found.length === 1 && /^\s*\d/.test(piece) && !DATE_AFTER.test(piece.replace(/^\s*\d+/, "")) ? "before the name" : "none";
}

/** All the items. The app reads the first MAX_ITEMS of them. */
export function splitAll(text: string): string[] {
  const items: string[] = [];
  for (const line of text.split(/[\n;]+/)) {
    const bits = line.split(BREAK); // words, break, words, break...
    let open = bits[0];
    for (let i = 1; i < bits.length; i += 2) {
      const left = money(open);
      const rights = bits.slice(i + 1).filter((_, n) => n % 2 === 0).map(money);
      const right = rights.find((r) => r !== "none") ?? "none";
      // Cut only when both sides have an amount, written the same way.
      if (left !== "none" && left === right) {
        items.push(open);
        open = bits[i + 1];
      } else open += bits[i] + bits[i + 1];
    }
    items.push(open);
  }
  return items.map((s) => s.trim()).filter(Boolean);
}

export const splitItems = (text: string) => splitAll(text).slice(0, MAX_ITEMS);
