"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { todayInMalaysia } from "@/brain/date";
import { type Brain, loadBrain } from "@/brain/model";
import { apiStore, LockedError, post, UnsureError } from "@/store/api";
import { demoStore } from "@/store/demo";
import { demoData } from "@/store/demoData";
import type { NewMessage, Store } from "@/store/types";
import type { Draft } from "./draft";

export type Mode = "private" | "demo";
/** The message box. Kept here so it survives locking, while everything on screen is removed. */
export type Typed = {
  text: string;
  /** Your corrections, kept with the words they belong to. */
  fixed: Record<string, Draft>;
  /** Sent, but we never heard back. */
  waiting: NewMessage | null;
};
const HOURS_12 = 12 * 60 * 60 * 1000;
type Toast = { text: string; undo?: () => Promise<unknown>; bad?: boolean; key: number };
type App = {
  mode: Mode; store: Store; today: string; brain: Brain | null; brainFailed: boolean; loadModel(): void;
  /** Goes up whenever data changes, so screens load again. */
  version: number;
  /** Ids of rows just added, so they can be highlighted. */
  fresh: string[];
  /** Runs a change, then refreshes. Shows the problem and returns false if it fails. */
  change(run: () => Promise<unknown>, done?: { text: string; undo?: () => Promise<unknown>; fresh?: string[]; retry?: () => Promise<unknown> }): Promise<boolean>;
  refresh(): void;
  say(text: string, bad?: boolean): void;
  toast: Toast | null; hush(): void;
  typed: Typed; setTyped(t: Typed): void;
  locked: "checking" | "locked" | "open"; setLocked(v: "checking" | "locked" | "open"): void;
};
const Context = createContext<App | null>(null);
export const useApp = () => useContext(Context)!;

export const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

export function AppProvider({ mode, children }: { mode: Mode; children: React.ReactNode }) {
  const [locked, setLocked] = useState<App["locked"]>("checking");
  const [store, setStore] = useState<Store | null>(null);
  const [today, setToday] = useState("");
  const [brain, setBrain] = useState<Brain | null>(null);
  const [brainFailed, setBrainFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [fresh, setFresh] = useState<string[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [typed, setTyped] = useState<Typed>({ text: "", fixed: {}, waiting: null });
  const count = useRef(0);
  const lastUsed = useRef(0);

  useEffect(() => {
    const day = todayInMalaysia();
    setToday(day);
    if (mode === "demo") {
      let box: Storage | null = null;
      try { box = window.localStorage; } catch { /* private browsing */ }
      setStore(demoStore(box, () => demoData(day)));
      setLocked("open");
    } else setStore(apiStore(() => setLocked("locked"), () => { lastUsed.current = Date.now(); }));

    // Opened again after a while: the day may have changed, and it may have locked itself.
    const check = () => {
      if (document.visibilityState !== "visible") return;
      setToday(todayInMalaysia());
      if (mode === "private")
        post("/api/auth", { do: "status" }).then(() => { lastUsed.current = Date.now(); setLocked("open"); setVersion((v) => v + 1); }, (e) => {
          if (e instanceof LockedError) setLocked("locked");
          else setLocked((now) => (now === "checking" ? "locked" : now)); // offline: leave an open app open
        });
    };
    check();
    document.addEventListener("visibilitychange", check);
    // Left open on a desk: lock here too, at the same moment the server does.
    const timer = setInterval(() => { if (mode === "private" && lastUsed.current && Date.now() - lastUsed.current > HOURS_12) setLocked("locked"); }, 30_000);
    return () => { document.removeEventListener("visibilitychange", check); clearInterval(timer); };
  }, [mode]);

  useEffect(() => {
    if (locked === "open") lastUsed.current = Date.now();
    else { setToast(null); setFresh([]); } // may contain names and amounts
  }, [locked]);

  const loadModel = useCallback(() => {
    setBrainFailed(false);
    const mine = mode === "private" ? loadBrain("/api/model/mine") : Promise.reject();
    mine.catch(() => loadBrain("/model/v1")).then(setBrain, () => setBrainFailed(true));
  }, [mode]);
  useEffect(() => { if (locked === "open") loadModel(); }, [locked, loadModel]);

  const say = useCallback((text: string, bad = false) => setToast({ text, bad, key: ++count.current }), []);
  const change = useCallback<App["change"]>(async (run, done) => {
    try {
      await run();
    } catch (e) {
      if (e instanceof LockedError) return false;
      setToast({ text: e instanceof UnsureError ? `${e.message} It may or may not have worked.` : message(e), bad: true, undo: done?.retry, key: ++count.current });
      setVersion((v) => v + 1); // show what is really saved
      return false;
    }
    setFresh(done?.fresh ?? []);
    setVersion((v) => v + 1);
    if (done) setToast({ text: done.text, undo: done.undo, key: ++count.current });
    return true;
  }, []);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => (store ? {
    mode, store, today, brain, brainFailed, loadModel, version, fresh, change, refresh, say, toast, hush: () => setToast(null), typed, setTyped, locked, setLocked,
  } : null), [mode, store, today, brain, brainFailed, loadModel, version, fresh, change, refresh, say, toast, typed, locked]);
  return value && <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Loads data for a screen, and loads it again after every change. Old data stays visible meanwhile. */
export function useLoad<T>(load: (store: Store) => Promise<T>, deps: unknown[]): { data: T | null; error: string | null } {
  const { store, version, locked } = useApp();
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    if (locked !== "open") return;
    let current = true;
    load(store).then((data) => current && setState({ data, error: null }), (e) => current && setState((s) => ({ ...s, error: message(e) })));
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, version, locked, ...deps]);
  return state;
}
