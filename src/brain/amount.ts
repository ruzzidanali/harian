/** Turns "rm12.50", "1.2k" or "1,200" into sen. Whole numbers only, so sums are always exact. */

const MOST = 100_000_000; // RM1,000,000

export function parseAmount(text: string): number | null {
  let t = text.toLowerCase().trim();
  let extra = 0;
  let m = t.match(/^(?:(.+?)\s*(?:ringgit|hengget)\s*)?(\d{1,2})\s*sen$/); // 50 sen, 12 ringgit 50 sen
  if (m) {
    extra = Number(m[2]);
    if (!m[1]) return extra || null;
    t = m[1];
  }
  if (/^rm\s*\d{1,3}(?: \d{3})+$/.test(t)) t = t.replaceAll(" ", ""); // rm1 200

  // From here there must be exactly one number. "15 4299" is two, so it is refused.
  t = t.replace(/^rm\s*/, "").replace(/\s*(?:ringgit|hengget|rm)$/, "");
  let whole: string, part: string, places: number;
  if ((m = t.match(/^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/)) || (m = t.match(/^(\d+)(?:[.,](\d{1,2}))?$/))) {
    [whole, part, places] = [m[1].replaceAll(",", ""), m[2] ?? "", 2];
  } else if ((m = t.match(/^(\d+)(?:\.(\d{1,5}))?k$/))) {
    [whole, part, places] = [m[1], m[2] ?? "", 5];
  } else return null;
  const sen = Number(whole + part.padEnd(places, "0")) + extra;
  return sen > 0 && sen <= MOST ? sen : null;
}

export function formatSen(sen: number): string {
  const ringgit = Math.trunc(sen / 100).toString().replace(/\B(?=(\d{3})+$)/g, ",");
  return `RM${ringgit}.${String(sen % 100).padStart(2, "0")}`;
}
