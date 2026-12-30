import type { Metadata } from "next";
import check from "../../../../ml/reports/check.json";
import hand from "../../../../ml/reports/hand.json";

export const metadata: Metadata = { title: "How it works" };

const pct = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);
const ROWS = [
  ["type", "Kind of message"], ["amount", "Amount"], ["date", "Date"], ["category", "Category"], ["all_correct", "Everything right"],
] as const;

function Scores({ data, caption }: { data: typeof check; caption: string }) {
  return (
    <table className="mt-5 w-full max-w-xl text-left tabular-nums">
      <caption className="pb-3 text-left text-soft">{caption}</caption>
      <thead><tr className="border-b-2 border-ink"><th className="py-2" scope="col">Got right</th><th scope="col" className="w-24">Model</th><th scope="col" className="w-24">Rules</th></tr></thead>
      <tbody>
        {ROWS.map(([key, name]) => (
          <tr key={key} className="border-b border-rule last:font-bold">
            <th scope="row" className="py-2.5 font-[inherit]">{name}</th><td>{pct(data.model[key])}</td><td>{pct(data.rules[key])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Page() {
  const final = hand.hand_final;
  return (
    <main className="max-w-[66ch] text-lg leading-relaxed [&_h2]:mt-14 [&_h2]:text-2xl [&_h2]:font-bold [&_p]:mt-4">
      <h1 className="text-4xl leading-tight font-bold tracking-tight sm:text-5xl">How a 1.2 MB model reads your spending</h1>
      <p>It has one job: read a short message and say what kind it is, which category it belongs to, and which words are the amount, the date and the thing itself. Ordinary code does the rest, so sums and dates are never guessed.</p>

      <h2>What happens to “beli 2 ayam 15”</h2>
      <ol className="mt-4 list-decimal space-y-3 pl-6">
        <li>The message is cut into words, and each word into small pieces. “ayam” becomes ay, ya, am and so on, which is why “aym” still makes sense to it.</li>
        <li>Each word becomes 64 numbers the model learned during training.</li>
        <li>It looks at every word together with its neighbours, twice. That is how it learns the 2 is a quantity and the 15 is money.</li>
        <li>It answers: money out, food, RM15.</li>
      </ol>

      <h2>How it was taught</h2>
      <p>It started knowing nothing, with about 600,000 random numbers. It practised on about 14,000 made-up messages in BM, English and a mix, some with typos and short forms such as “mkn” and “esk”. After every batch the numbers moved slightly towards the right answers.</p>

      <h2>Is it better than simple rules?</h2>
      <p>Overall, yes. The rules are plain code: look for known words, take the last number as the amount. Both sat the same tests.</p>
      <Scores data={final} caption={`${final.model.messages} messages written by hand, not used in training`} />
      <Scores data={check} caption={`${check.model.messages.toLocaleString("en")} made-up messages. The sentence patterns were new to it, and so were about a third of the words and phrases`} />
      <p className="text-soft">For the second table, the model had never seen those patterns. The version you can try here was then trained once more with them included, so it knows more words.</p>
      <p className="text-soft">With only {final.model.messages} messages, the first table can be off by about 9 points either way. The model scored 85% on it the first time and was improved after a review, so treat the newer score as a little generous. The real exam is still to come: messages from daily life.</p>

      <h2>What it gets wrong</h2>
      <ul className="mt-4 list-disc space-y-3 pl-6">
        <li><b>Categories of words it never met.</b> It put “baju melayu” under family instead of shopping.</li>
        <li><b>Amounts, once in a while.</b> It found every amount in the hand-written test, but not in all the made-up ones. That is why you always confirm before saving.</li>
        <li><b>Being too sure.</b> It can still sound certain about nonsense, so the app also asks when a name or an amount is missing.</li>
        <li><b>Anything outside its six kinds of message.</b> It cannot chat, and it does not know facts.</li>
      </ul>

      <h2>Where your words go</h2>
      <p>Nowhere. The model is downloaded once and runs on your device, and this site blocks connections to any other address.</p>
    </main>
  );
}
