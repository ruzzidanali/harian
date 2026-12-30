"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatSen } from "@/brain/amount";
import { todayInMalaysia } from "@/brain/date";
import { type Brain, loadBrain } from "@/brain/model";
import { type Detail, readDetail } from "@/brain/read";
import { MAX_ITEMS, splitAll } from "@/brain/split";
import { Highlight } from "./Highlight";
import { CATEGORY_NAME, showDate, TYPE_NAME } from "./words";

const EXAMPLES = ["beli 2 ayam 15", "gaji masuk 3,000", "TNB 85 due 5 Jan", "call plumber tomorrow", "penat gila hari ni", "berapa belanja makan bulan ni"];

export function Try() {
  const [text, setText] = useState("lunch 12, petrol 50");
  const [brain, setBrain] = useState<Brain | null>(null);
  const [problem, setProblem] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  // Grow with the message, so nothing scrolls out of sight.
  useLayoutEffect(() => {
    const el = box.current!;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  const load = () => { setProblem(false); loadBrain("/model/v1").then(setBrain, () => setProblem(true)); };
  useEffect(load, []);
  const items = useMemo(() => (brain ? readDetail(text, brain, todayInMalaysia()) : []), [text, brain]);

  return (
    <main>
      <h1 className="max-w-[18ch] text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">Write it the way you’d text it.</h1>
      <p className="mt-4 max-w-[58ch] text-lg text-soft">
        BM, English or a mix. A small model trained from zero marks the amount, the date and what it was for, on your own device.
      </p>

      <div className="sheet mt-10 pl-4 sm:pl-8">
        <label htmlFor="message" className="sr-only">Your message</label>
        <textarea ref={box} id="message" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} spellCheck={false}
          autoCapitalize="off" placeholder="lunch 12"
          className="ruled block w-full resize-none text-2xl font-medium placeholder:text-soft/60 focus:outline-none sm:text-3xl" />
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Examples">
          {EXAMPLES.map((e) => <button key={e} type="button" className="btn-line text-sm" onClick={() => setText(e)}>{e}</button>)}
        </div>

        <section aria-label="What the model read" aria-live="polite" className="mt-10">
          {problem && <p>The model could not be downloaded. Check your connection. <button type="button" className="btn-line ml-2" onClick={load}>Try again</button></p>}
          {!problem && !brain && <p className="text-soft">Loading the model (1.2 MB)…</p>}
          {brain && items.length === 0 && <p className="text-soft">Type something above to see how it reads it.</p>}
          <ol className="space-y-10">{items.map((item, i) => <Result key={i} item={item} />)}</ol>
          {splitAll(text).length > MAX_ITEMS && <p className="mt-6 text-soft">Only the first {MAX_ITEMS} items are read.</p>}
        </section>
      </div>

      <p className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm text-soft">
        <span><span className="mark mark-NAME">what</span> it was for</span>
        <span><span className="mark mark-AMOUNT">how much</span></span>
        <span><span className="mark mark-DATE">when</span></span>
        <span>Nothing you type leaves this page.</span>
      </p>
    </main>
  );
}

function Result({ item }: { item: Detail }) {
  const unsure = item.type === "unsure";
  const facts: [string, string][] = [];
  if (!unsure) {
    if (item.category) facts.push(["Category", CATEGORY_NAME[item.category]]);
    if (item.amountSen !== null) facts.push(["Amount", formatSen(item.amountSen)]);
    if (item.dateUnclear) facts.push(["Date", `it would ask, “${item.dateUnclear}” is unclear`]);
    if (item.date) facts.push([item.type === "bill" ? "Due" : "Date", showDate(item.date)]);
  }
  return (
    <li data-testid="item">
      <p className="text-xl leading-relaxed break-words sm:text-2xl"><Highlight item={item} /></p>
      <dl className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <div><dt className="sr-only">Type</dt><dd className="text-lg font-bold">{unsure ? "Not sure what this is" : TYPE_NAME[item.type as keyof typeof TYPE_NAME]}</dd></div>
        {facts.map(([k, v]) => <div key={k}><dt className="inline text-soft">{k} </dt><dd className="inline font-semibold">{v}</dd></div>)}
        {!unsure && <div><dt className="inline text-soft">Sure </dt><dd className="inline">{Math.floor(item.sure * 100)}%</dd></div>}
      </dl>
      {unsure && <p className="mt-1 text-soft">The app will ask you instead of guessing.</p>}
    </li>
  );
}
