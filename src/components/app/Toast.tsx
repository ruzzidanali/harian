"use client";
import { useEffect, useRef } from "react";
import { useApp } from "./context";

export function ToastBar() {
  const { toast, hush, change } = useApp();
  const busy = useRef(false);
  useEffect(() => {
    if (!toast) return;
    busy.current = false;
    const t = setTimeout(hush, toast.bad ? 8000 : 6000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast?.key]);
  return (
    <div role="status" className="absolute inset-x-0 bottom-full mx-auto max-w-3xl px-4 pb-3 sm:px-8 empty:hidden">
      {toast && (
        <div className={`flex min-h-12 items-center gap-3 rounded-lg px-4 py-1 ${toast.bad ? "bg-margin text-[#1c0a08]" : "bg-ink text-paper"}`}>
          <span className="flex-1 py-1.5">{toast.text}</span>
          {toast.undo && (
            <button type="button" className="min-h-11 px-2 font-bold underline underline-offset-4"
              onClick={() => { if (busy.current) return; busy.current = true; void change(toast.undo!, { text: "Undone", retry: toast.undo }); }}>{toast.bad ? "Try again" : "Undo"}</button>
          )}
        </div>
      )}
    </div>
  );
}
