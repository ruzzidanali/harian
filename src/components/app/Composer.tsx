"use client";
import { useMemo, useRef, useState } from "react";
import { CATEGORIES, type MsgType, TYPES } from "@/brain/model";
import { type Detail, readDetail } from "@/brain/read";
import { MAX_ITEMS, splitAll } from "@/brain/split";
import { CATEGORY_NAME, TYPE_NAME } from "@/components/words";
import { type Answer, answer } from "@/lib/questions";
import { buildMessage, newId } from "@/lib/rows";
import { UnsureError } from "@/store/api";
import type { NewMessage } from "@/store/types";
import { message, useApp } from "./context";
import { type Draft, draftProblem, toConfirmed, toDraft, withType } from "./draft";

export function Composer() {
  const { brain, brainFailed, loadModel, today, store, change, say, typed, setTyped } = useApp();
  const { text, fixed, waiting } = typed;
  const [reply, setReply] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const items = useMemo(() => (brain && text.trim() ? readDetail(text, brain, today) : []), [text, brain, today]);
  const cards = items.map((item, i) => {
    const key = `${i}:${item.raw}`;
    return { key, item, draft: fixed[key] ?? toDraft(item) };
  });
  const problems = cards.map((c) => draftProblem(c.draft));
  const saving = cards.filter((c) => !c.draft.skip && c.draft.type !== "question");
  const question = cards.find((c) => !c.draft.skip && c.draft.type === "question");
  const ready = cards.some((c) => !c.draft.skip) && problems.every((p) => !p);

  const type = (value: string) => {
    setTyped({ ...typed, text: value });
    setReply(null);
    const el = box.current!;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  };

  const clear = () => {
    setTyped({ text: "", fixed: {}, waiting: null });
    if (box.current) box.current.style.height = "auto";
  };

  /** Runs one thing at a time, so a double tap can't do it twice. */
  async function once(run: () => Promise<void>) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    await run();
    setBusy(false);
    sending.current = false;
  }

  /** Safe to repeat: the same message id is only ever saved once. */
  async function deliver(m: NewMessage): Promise<boolean> {
    const count = Object.values(m.rows).flat().length;
    let unsure = false;
    const ok = await change(async () => {
      try { await store.saveMessage(m); } catch (e) { unsure = e instanceof UnsureError; throw e; }
    }, {
      text: count === 1 ? "Saved" : `Saved ${count} items`, undo: () => store.undoMessage(m.id),
      fresh: Object.values(m.rows).flat().map((r) => r.id),
    });
    if (unsure) setTyped({ text, fixed, waiting: m });
    return ok;
  }

  const send = () => once(async () => {
    if (!ready || !brain || waiting) return;
    if (saving.length) {
      const m = buildMessage(newId(), text.trim(), today, brain.version, items,
        cards.map((c) => (c.draft.type === "question" ? null : toConfirmed(c.draft))));
      if (!(await deliver(m))) return;
    }
    if (question) {
      try { setReply(await answer(question.item.text, store, today)); } catch (e) { return say(message(e), true); }
    }
    clear();
  });
  const again = () => once(async () => { if (waiting && (await deliver(waiting))) clear(); });
  const takeBack = () => once(async () => {
    if (waiting && (await change(() => store.undoMessage(waiting.id)))) setTyped({ text, fixed, waiting: null });
  });

  if (waiting)
    return (
      <div className="mx-auto max-w-3xl px-4 py-3 sm:px-8" role="alert">
        <p className="font-semibold">Harian didn’t hear back about “{waiting.text}”.</p>
        <p className="text-soft">It may already be saved. Trying again won’t save it twice.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={busy} onClick={again}>Try again</button>
          <button type="button" className="btn-line" disabled={busy} onClick={takeBack}>Change it first</button>
        </div>
      </div>
    );

  return (
    <form className="mx-auto max-w-3xl px-4 pt-3 sm:px-8" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {(cards.length > 0 || reply) && (
        <div className="max-h-[min(45dvh,calc(100dvh-var(--keyboard,0px)-9rem))] overflow-y-auto overscroll-contain pb-3" data-testid="cards">
          {reply && <Reply reply={reply} onClose={() => setReply(null)} onPick={(q) => { type(q); box.current?.focus(); }} />}
          <ul className="space-y-4">
            {cards.map(({ key, item, draft }, i) => (
              <Card key={key} item={item} draft={draft} problem={problems[i]} many={cards.length > 1} today={today}
                onChange={(d) => setTyped({ ...typed, fixed: { ...fixed, [key]: d } })} />
            ))}
          </ul>
          {splitAll(text).length > MAX_ITEMS && <p className="mt-3 text-sm text-soft">Only the first {MAX_ITEMS} items are read. Send the rest separately.</p>}
        </div>
      )}
      {brainFailed && <p className="pb-2 text-sm">The model could not be downloaded. <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={loadModel}>Try again</button></p>}
      <div className="flex items-end gap-2">
        <label htmlFor="composer" className="sr-only">New message</label>
        <textarea ref={box} id="composer" rows={1} value={text} maxLength={500} placeholder="lunch 12" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
          className="field min-h-12 flex-1 resize-none py-2.5 text-lg leading-6" />
        <button className="btn min-h-12 min-w-20" disabled={!ready || busy}>{busy ? "…" : question && !saving.length ? "Ask" : "Save"}</button>
      </div>
    </form>
  );
}

function Reply({ reply, onClose, onPick }: { reply: Answer; onClose: () => void; onPick: (q: string) => void }) {
  return (
    <div role="status" className="flex items-start gap-3 pb-2">
      <div className="flex-1">
        {"text" in reply ? (
          <>
            <p className="text-xl font-semibold">{reply.text}</p>
            {reply.list && <ul className="mt-1 space-y-1">{reply.list.map((l, i) => <li key={i} className="whitespace-pre-line">{l}</li>)}</ul>}
          </>
        ) : (
          <>
            <p className="font-semibold">I can’t answer that yet. Try one of these:</p>
            <div className="mt-2 flex flex-wrap gap-2">{reply.examples.map((q) => <button key={q} type="button" className="btn-line text-sm" onClick={() => onPick(q)}>{q}</button>)}</div>
          </>
        )}
      </div>
      <button type="button" className="min-h-11 px-2 underline underline-offset-4" onClick={onClose}>Close</button>
    </div>
  );
}

const PICK: MsgType[] = ["expense", "income", "bill", "task", "diary", "question"];

function Card({ item, draft, problem, many, today, onChange }: {
  item: Detail; draft: Draft; problem: string | null; many: boolean; today: string; onChange: (d: Draft) => void;
}) {
  const set = (part: Partial<Draft>) => onChange({ ...draft, ...part });
  const t = draft.type;
  const label = (s: string) => `${s} for ${item.raw}`;
  if (draft.skip)
    return <li data-testid="card" className="flex items-center gap-3 border-l-2 border-rule pl-3 text-soft"><s className="flex-1 truncate">{item.raw}</s><button type="button" className="min-h-11 px-2 underline underline-offset-4" onClick={() => set({ skip: false })}>Put back</button></li>;

  return (
    <li data-testid="card" className="border-l-2 border-margin pl-3">
      {many && <p className="truncate text-sm text-soft">{item.raw}</p>}
      {t === null ? (
        <div>
          <p className="font-semibold">What is this?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PICK.map((p) => <button key={p} type="button" className="btn-line" onClick={() => onChange(withType(draft, p, item, today))}>{TYPE_NAME[p]}</button>)}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={label("Kind")} value={t} onChange={(e) => onChange(withType(draft, e.target.value as MsgType, item, today))} className="field w-auto font-semibold">
            {TYPES.map((v) => <option key={v} value={v}>{TYPE_NAME[v]}</option>)}
          </select>
          {(t === "expense" || t === "income" || t === "bill") && (
            <span className="field flex w-32 items-center gap-1 has-[input:focus]:border-ink"><span aria-hidden="true">RM</span>
              <input aria-label={label("Amount")} inputMode="decimal" value={draft.amount} onChange={(e) => set({ amount: e.target.value })} className="w-full min-w-0 bg-transparent font-semibold focus:outline-none" /></span>
          )}
          {t === "expense" && (
            <select aria-label={label("Category")} value={draft.category} onChange={(e) => set({ category: e.target.value as Draft["category"] })} className="field w-auto">
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_NAME[c]}</option>)}
            </select>
          )}
          {t !== "question" && t !== "diary" && (
            <input aria-label={label(t === "task" ? "To do" : "What")} value={draft.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} className="field min-w-40 flex-1" />
          )}
          {t !== "question" && (
            <input aria-label={label(t === "bill" ? "Due" : "Date")} type="date" value={draft.date} onChange={(e) => set({ date: e.target.value, askDate: null })} className="field w-auto" />
          )}
          {t === "bill" && (
            <select aria-label={label("Repeats")} value={draft.repeats} onChange={(e) => set({ repeats: e.target.value as Draft["repeats"] })} className="field w-auto">
              <option value="once">Once</option><option value="monthly">Every month</option><option value="yearly">Every year</option>
            </select>
          )}
          {many && <button type="button" className="min-h-11 px-2 text-soft underline underline-offset-4" onClick={() => set({ skip: true })}>Leave out</button>}
        </div>
      )}
      {problem && t !== null && (
        <p className="mt-1 font-semibold">{problem}
          {draft.askDate && (t === "bill" || t === "task") && <button type="button" className="ml-2 min-h-11 underline underline-offset-4" onClick={() => set({ askDate: null })}>No date</button>}
        </p>
      )}
    </li>
  );
}
