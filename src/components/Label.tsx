"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CATEGORIES, type Category, type MsgType, TYPES } from "@/brain/model";
import { clean, tokenSpans } from "@/brain/tokens";
import { fromJsonl, type Part, type Row, toJsonl, toRow } from "./labels";
import { CATEGORY_NAME, TYPE_NAME } from "./words";

const GOAL = 200;
const STORE = "harian-labels";
const PENS: { part: Exclude<Part, null>; name: string }[] = [
  { part: "NAME", name: "What" }, { part: "AMOUNT", name: "How much" }, { part: "DATE", name: "When" },
];
type Draft = { text: string; parts: Part[]; type: MsgType | null; category: Category | null };
const draftOf = (text: string): Draft => ({ text, parts: tokenSpans(clean(text)).map(() => null), type: null, category: null });

export function Label() {
  const [ready, setReady] = useState(false);
  const [queue, setQueue] = useState<string[]>([]);
  const [done, setDone] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [paste, setPaste] = useState("");
  const [pen, setPen] = useState<Exclude<Part, null>>("NAME");
  const [note, setNote] = useState("");
  const [stored, setStored] = useState(true);
  const file = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLHeadingElement>(null);

  /** Takes over what is in the browser's storage. Also runs when another tab changes it. */
  const sync = useCallback(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
      setDone((Array.isArray(saved.done) ? saved.done : []).map(toRow).filter((r: Row | null) => r !== null));
      const waiting = (Array.isArray(saved.queue) ? saved.queue : []).filter((t: unknown) => typeof t === "string");
      setQueue(waiting);
      setEditing(null);
      // Keep half-finished marks if the message is still next in line.
      setDraft((now) => (now && now.text === waiting[0] ? now : waiting[0] ? draftOf(waiting[0]) : null));
    } catch { setStored(false); }
  }, []);
  useEffect(() => {
    sync();
    setReady(true);
    const changed = (e: StorageEvent) => { if (e.key === STORE || e.key === null) sync(); };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [sync]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(STORE, JSON.stringify({ queue, done })); setStored(true); } catch { setStored(false); }
  }, [ready, queue, done]);

  function add() {
    const lines = paste.split("\n").map((l) => l.trim()).filter(Boolean);
    const have = new Set([...queue, ...done.map((row) => row.text)]);
    const usable = lines.filter((l) => l.length <= 500 && tokenSpans(clean(l)).length > 0 && !have.has(l) && have.add(l));
    const list = [...queue, ...usable];
    setQueue(list);
    if (!draft && list[0]) setDraft(draftOf(list[0]));
    setPaste("");
    setNote(usable.length < lines.length ? `Skipped ${lines.length - usable.length}: repeated, too long or no words.` : "");
  }

  const show = (list: string[]) => { setQueue(list); setEditing(null); setDraft(list[0] ? draftOf(list[0]) : null); };

  function save() {
    if (!draft?.type) return;
    const { text, parts, type } = draft;
    const row: Row = { text, parts, type, category: type === "expense" ? draft.category : null };
    setDone(editing === null ? [...done, row] : done.map((old, i) => (i === editing ? row : old)));
    show(editing === null ? queue.slice(1) : queue);
    card.current?.focus();
  }

  // The finished row stays in the list until the change is saved.
  function edit(index: number) {
    setEditing(index);
    setDraft({ ...done[index] });
    card.current?.scrollIntoView({ block: "center" });
  }

  function remove() {
    if (editing === null) return show(queue.slice(1));
    if (!window.confirm("Delete this finished message?")) return;
    setDone(done.filter((_, i) => i !== editing));
    show(queue);
  }

  function download() {
    const url = URL.createObjectURL(new Blob([toJsonl(done)], { type: "application/jsonl" }));
    Object.assign(document.createElement("a"), { href: url, download: "real_test.jsonl" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function open(chosen: File | undefined) {
    if (!chosen) return;
    const { rows, bad } = fromJsonl(await chosen.text());
    const have = new Set(done.map((r) => r.text));
    const fresh = rows.filter((r) => !have.has(r.text));
    setDone([...done, ...fresh]);
    setNote(`Added ${fresh.length} from the file.${bad ? ` ${bad} lines could not be read.` : ""}`);
    if (file.current) file.current.value = "";
  }

  const complete = draft?.type && (draft.type !== "expense" || draft.category);
  const cleaned = draft ? clean(draft.text) : "";
  const spans = draft ? tokenSpans(cleaned) : [];

  return (
    <main>
      <h1 className="text-4xl leading-tight font-bold tracking-tight sm:text-5xl">Write the exam</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-soft">
        The model learned from made-up messages. To know if it works for you, it needs about {GOAL} of your real ones, with the right answers marked by you. It never trains on these.
      </p>
      <p className="mt-3 max-w-[60ch] text-soft">
        Everything stays in this browser. Download the file often, because clearing your browser deletes it.
        {!stored && <strong className="text-ink"> This browser is not saving your work, so download before you close the page.</strong>}
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <p className="mr-auto text-lg font-semibold" data-testid="count">{done.length} of {GOAL} done</p>
        <input ref={file} id="open" type="file" accept=".jsonl" className="sr-only" tabIndex={-1} aria-label="Choose a saved file" onChange={(e) => open(e.target.files?.[0])} />
        <button type="button" className="btn-line" onClick={() => file.current?.click()}>Open saved file</button>
        <button type="button" className="btn" disabled={!done.length} onClick={download}>Download file</button>
      </div>
      <p role="status" className="mt-2 min-h-6 text-soft">{note}</p>

      <div className="sheet mt-4 pl-4 sm:pl-8">
        <h2 ref={card} tabIndex={-1} className="text-xl font-bold focus:outline-none">
          {editing !== null ? "Change this one" : draft ? `Mark this one${queue.length > 1 ? ` (${queue.length - 1} waiting)` : ""}` : "Add your messages"}
        </h2>
        {draft && (
          <div className="mt-4">
            <p className="text-soft">Choose a pen, then tap the words. Tap again to clear.</p>
            <div role="group" aria-label="Pen" className="mt-3 flex flex-wrap gap-2">
              {PENS.map((p) => (
                <button key={p.part} type="button" aria-pressed={pen === p.part} onClick={() => setPen(p.part)}
                  className="btn-line aria-pressed:border-ink aria-pressed:shadow-[0_3px_0_var(--ink)]"><span className={`mark mark-${p.part}`}>{p.name}</span></button>
              ))}
            </div>
            <p className="mt-5 flex flex-wrap gap-x-1 gap-y-2 text-2xl">
              {spans.map((s, i) => {
                const part = draft.parts[i];
                return (
                  <button key={i} type="button" data-testid="word"
                    aria-label={`${cleaned.slice(s.start, s.end)}, ${part ? PENS.find((p) => p.part === part)!.name : "not marked"}`}
                    onClick={() => setDraft({ ...draft, parts: draft.parts.map((old, j) => (j === i ? (old === pen ? null : pen) : old)) })}
                    className="min-h-11 min-w-11 px-1"><span className={part ? `mark mark-${part}` : ""}>{cleaned.slice(s.start, s.end)}</span></button>
                );
              })}
            </p>
            <Choice label="What kind of message is it?" options={TYPES} names={TYPE_NAME} value={draft.type}
              onPick={(type) => setDraft({ ...draft, type })} />
            {draft.type === "expense" && (
              <Choice label="Category" options={CATEGORIES} names={CATEGORY_NAME} value={draft.category}
                onPick={(category) => setDraft({ ...draft, category })} />
            )}
            <div className="mt-7 flex gap-3">
              <button type="button" className="btn" disabled={!complete} onClick={save}>{editing === null ? "Save and next" : "Save change"}</button>
              {editing !== null && <button type="button" className="btn-line" onClick={() => show(queue)}>Cancel</button>}
              <button type="button" className="btn-line" onClick={remove}>{editing === null ? "Remove" : "Delete"}</button>
            </div>
          </div>
        )}
        <div className={draft ? "mt-12" : "mt-4"}>
          <label htmlFor="paste" className="font-semibold">Your messages, one per line</label>
          <textarea id="paste" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} spellCheck={false}
            placeholder={"kopi 4.50\nmaxis 98 sebelum 15hb"} className="ruled mt-2 block w-full text-xl placeholder:text-soft/60 focus:outline-none" />
          <button type="button" className="btn mt-4" disabled={!paste.trim()} onClick={add}>Add messages</button>
        </div>
      </div>

      <details className="mt-12 max-w-[62ch]">
        <summary className="min-h-11 cursor-pointer text-lg font-semibold">How to mark them</summary>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-soft">
          <li>Write them how you’d really type, typos included. Don’t make them easy.</li>
          <li><b className="text-ink">Money out</b> is already paid: “tnb 85”. <b className="text-ink">Bill</b> still has to be paid: “tnb 85 due 5 jan”.</li>
          <li>Mark RM as part of <b className="text-ink">How much</b>. Leave quantities such as “2 ayam” unmarked.</li>
          <li>For a to do, <b className="text-ink">What</b> is the job itself: “call plumber”.</li>
          <li>Diary entries and questions need no marks.</li>
          <li>Put one item on each line, not “lunch 12, petrol 50”.</li>
        </ul>
      </details>

      {done.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Done</h2>
          <ol className="mt-2">
            {done.map((row, i) => (
              <li key={`${i}-${row.text}`} className="flex items-center gap-3 border-b border-rule py-1">
                <span className="min-w-0 flex-1 break-words">{row.text}</span>
                <span className="text-sm text-soft">{row.category ? CATEGORY_NAME[row.category] : TYPE_NAME[row.type]}</span>
                <button type="button" className="min-h-11 px-2 underline underline-offset-4" aria-label={`Edit ${row.text}`} onClick={() => edit(i)}>Edit</button>
              </li>
            )).reverse()}
          </ol>
        </section>
      )}
    </main>
  );
}

function Choice<T extends string>({ label, options, names, value, onPick }: {
  label: string; options: readonly T[]; names: Record<T, string>; value: T | null; onPick: (v: T) => void;
}) {
  return (
    <fieldset className="mt-6">
      <legend className="font-semibold">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={value === o} onClick={() => onPick(o)}
            className="btn-line aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper">{names[o]}</button>
        ))}
      </div>
    </fieldset>
  );
}
