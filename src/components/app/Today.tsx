"use client";
import Link from "next/link";
import { formatSen } from "@/brain/amount";
import { addDays } from "@/lib/days";
import { totals } from "@/lib/totals";
import { useApp, useLoad } from "./context";
import { BillLine, Empty, Failed, MoneyLine, Sub, TaskLine, Title } from "./parts";

const long = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

export function Today() {
  const { today } = useApp();
  const { data, error } = useLoad(async (s) => {
    const [money, bills, tasks] = await Promise.all([s.money(today, today), s.bills(), s.tasks()]);
    return { money, bills, tasks };
  }, [today]);
  if (!data) return <main><Title>{long(today)}</Title><Failed error={error} /></main>;
  const { outSen, inSen } = totals(data.money);
  const bills = data.bills.filter((b) => b.next_due !== null && b.next_due <= addDays(today, 7));
  const tasks = data.tasks.filter((t) => (t.done_at ? false : t.due_date === null || t.due_date <= today));
  const nothing = !data.money.length && !data.bills.length && !data.tasks.length;

  return (
    <main>
      <Title>{long(today)}</Title>
      <Failed error={error} />
      {nothing && <p className="mt-4 max-w-[48ch] text-lg text-soft">Nothing here yet. Write what you spent, what you owe or what you need to do in the box below, the way you’d text it.</p>}

      {!nothing && <>
        <Sub>{outSen ? `Spent ${formatSen(outSen)}` : "Nothing spent yet"}{inSen ? `, ${formatSen(inSen)} came in` : ""}</Sub>
        {data.money.length > 0 && <ul className="mt-1">{data.money.map((m) => <MoneyLine key={m.id} row={m} />)}</ul>}

        <Sub>To do</Sub>
        {tasks.length ? <ul className="mt-1">{tasks.map((t) => <TaskLine key={t.id} row={t} />)}</ul> : <Empty>All clear for today.</Empty>}

        <Sub>Bills in the next 7 days</Sub>
        {bills.length ? <ul className="mt-1">{bills.map((b) => <BillLine key={b.id} row={b} />)}</ul> : <Empty>None due.</Empty>}
      </>}
      <p className="mt-9"><Link href="/diary?write=1" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Write in the diary</Link></p>
    </main>
  );
}
