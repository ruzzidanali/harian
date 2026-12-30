"use client";
import { formatSen } from "@/brain/amount";
import { endOfMonth } from "@/lib/days";
import { useApp, useLoad } from "./context";
import { BillLine, Empty, Failed, Title } from "./parts";

export function Bills() {
  const { today } = useApp();
  const { data, error } = useLoad((s) => s.bills(), []);
  const due = data?.filter((b) => b.next_due !== null && b.next_due <= endOfMonth(today)) ?? [];
  return (
    <main>
      <Title>Bills</Title>
      <Failed error={error} />
      {data && (data.length ? <>
        <p className="mt-3 text-lg text-soft">{due.length ? `${formatSen(due.reduce((n, b) => n + (b.amount_sen ?? 0), 0))} still to pay by the end of this month${due.some((b) => !b.amount_sen) ? ", plus bills without an amount" : ""}.` : "Nothing more to pay this month."}</p>
        <ul className="mt-5">{data.map((b) => <BillLine key={b.id} row={b} />)}</ul>
      </> : <Empty>No bills yet. Try “TNB 85 due 5 Jan” or “astro 120 setiap bulan”.</Empty>)}
    </main>
  );
}
