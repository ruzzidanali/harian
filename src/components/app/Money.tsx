"use client";
import { useState } from "react";
import { formatSen } from "@/brain/amount";
import { CATEGORIES } from "@/brain/model";
import { CATEGORY_NAME } from "@/components/words";
import { addMonths, endOfMonth, startOfMonth } from "@/lib/days";
import { totals } from "@/lib/totals";
import { useApp, useLoad } from "./context";
import { dayName, Empty, Failed, MoneyLine, Sub, Title } from "./parts";

export function Money() {
  const { today } = useApp();
  const [back, setBack] = useState(0);
  const month = addMonths(startOfMonth(today), -back);
  const { data, error } = useLoad(async (s) => ({ month, rows: await s.money(month, endOfMonth(month)) }), [month]);
  const rows = data?.month === month ? data.rows : null;
  const sum = totals(rows ?? []);
  const left = sum.inSen - sum.outSen;
  const top = Math.max(1, ...Object.values(sum.byCategory));
  const name = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}T00:00:00Z`));
  const days = [...new Set(rows?.map((r) => r.date))];

  return (
    <main>
      <div className="flex items-start justify-between gap-3">
        <Title>{name}</Title>
        <div className="flex">
          <Arrow label="Month before" d="M15 5l-7 7 7 7" onClick={() => setBack(back + 1)} />
          <Arrow label="Month after" d="M9 5l7 7-7 7" disabled={back === -12} onClick={() => setBack(back - 1)} />
        </div>
      </div>
      <Failed error={error} />
      {rows && <>
        <dl className="mt-5 grid grid-cols-3 gap-3">
          {[["Out", formatSen(sum.outSen)], ["In", formatSen(sum.inSen)], ["Left", `${left < 0 ? "-" : ""}${formatSen(Math.abs(left))}`]].map(([k, v]) => (
            <div key={k}><dt className="text-soft">{k}</dt><dd className="text-lg font-bold sm:text-2xl" data-testid={k}>{v}</dd></div>
          ))}
        </dl>
        {sum.outSen > 0 && (
          <ul className="mt-7 space-y-2.5" aria-label="Spending by category">
            {CATEGORIES.filter((c) => sum.byCategory[c]).sort((a, b) => sum.byCategory[b] - sum.byCategory[a]).map((c) => (
              <li key={c} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3">
                <span>{CATEGORY_NAME[c]}</span>
                <span className="h-4" aria-hidden="true"><span className="block h-full rounded-r bg-amount" style={{ width: `${(sum.byCategory[c] / top) * 100}%` }} /></span>
                <span className="text-right font-semibold">{formatSen(sum.byCategory[c])}</span>
              </li>
            ))}
          </ul>
        )}
        {days.map((d) => (
          <section key={d}>
            <Sub>{dayName(d, today)}</Sub>
            <ul className="mt-1">{rows.filter((r) => r.date === d).map((r) => <MoneyLine key={r.id} row={r} />)}</ul>
          </section>
        ))}
        {!rows.length && <Empty>No money in or out this month.</Empty>}
      </>}
    </main>
  );
}
const Arrow = ({ label, d, ...rest }: { label: string; d: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" aria-label={label} className="flex size-12 items-center justify-center disabled:opacity-30" {...rest}>
    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  </button>
);
