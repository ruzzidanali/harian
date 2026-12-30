"use client";
import { useEffect, useRef, useState } from "react";
import { addDays } from "@/lib/days";
import { newId } from "@/lib/rows";
import type { DiaryRow } from "@/store/types";
import { useApp, useLoad } from "./context";
import { Editor } from "./Editor";
import { dayName, Empty, Failed, Line, Sub, Title } from "./parts";

export function Diary() {
  const { today, store, change } = useApp();
  const [days, setDays] = useState(30);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const row = useRef<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const { data, error } = useLoad((s) => s.diary(addDays(today, -days), "9999-12-31"), [today, days]);
  useEffect(() => { if (new URLSearchParams(location.search).has("write")) box.current?.focus(); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    const id = (row.current ??= newId()); // the same id if you have to try again
    if (await change(() => store.put("diary", { id, date: today, text: text.trim(), message_id: null }), { text: "Saved", undo: () => store.remove("diary", id), fresh: [id] })) {
      setText("");
      row.current = null;
    }
    setBusy(false);
  }
  const dates = [...new Set(data?.map((d) => d.date))];
  return (
    <main>
      <Title>Diary</Title>
      <form onSubmit={save} className="mt-5">
        <label htmlFor="diary" className="font-semibold">What did you do today?</label>
        <textarea ref={box} id="diary" rows={3} value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} className="ruled mt-1 block w-full resize-y text-lg focus:outline-none" />
        <button className="btn mt-3" disabled={busy || !text.trim()}>Save</button>
      </form>
      <Failed error={error} />
      {data && !data.length && <Empty>Nothing written in the last {days} days.</Empty>}
      {dates.map((d) => (
        <section key={d}><Sub>{dayName(d, today)}</Sub><ul>{data!.filter((r) => r.date === d).map((r) => <Entry key={r.id} row={r} />)}</ul></section>
      ))}
      {data && days < 3650 && <button type="button" className="btn-line mt-8" onClick={() => setDays(days < 365 ? 365 : 3650)}>Show older</button>}
    </main>
  );
}
function Entry({ row }: { row: DiaryRow }) {
  const [open, setOpen] = useState(false);
  return (
    <Line id={row.id}>
      <button type="button" className="min-h-13 flex-1 py-3 text-left whitespace-pre-line" onClick={() => setOpen(true)}>{row.text}</button>
      {open && <Editor table="diary" row={row} onClose={() => setOpen(false)} />}
    </Line>
  );
}
