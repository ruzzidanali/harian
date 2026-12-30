"use client";
import type { TaskRow } from "@/store/types";
import { useApp, useLoad } from "./context";
import { Empty, Failed, Sub, TaskLine, Title } from "./parts";

export function Todo() {
  const { today } = useApp();
  const { data, error } = useLoad((s) => s.tasks(), []);
  const open = data?.filter((t) => !t.done_at) ?? [];
  const groups: [string, TaskRow[]][] = [
    ["Late", open.filter((t) => t.due_date !== null && t.due_date < today)],
    ["Today", open.filter((t) => t.due_date === today)],
    ["Coming up", open.filter((t) => t.due_date !== null && t.due_date > today)],
    ["Any day", open.filter((t) => t.due_date === null)],
    ["Done this week", data?.filter((t) => t.done_at) ?? []],
  ];
  return (
    <main>
      <Title>To do</Title>
      <Failed error={error} />
      {data && !data.length && <Empty>Nothing to do. Try “call plumber tomorrow”.</Empty>}
      {groups.filter(([, rows]) => rows.length).map(([name, rows]) => (
        <section key={name}><Sub>{name}</Sub><ul className="mt-1">{rows.map((t) => <TaskLine key={t.id} row={t} />)}</ul></section>
      ))}
    </main>
  );
}
