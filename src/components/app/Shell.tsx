"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Composer } from "./Composer";
import { AppProvider, type Mode, useApp } from "./context";
import { ToastBar } from "./Toast";
import { Unlock } from "./Unlock";

const TABS: [string, string, string][] = [
  ["/", "Today", "M5 4h14v16H5zM5 9h14"],
  ["/money", "Money", "M4 7h16v11H4zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5"],
  ["/bills", "Bills", "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
  ["/todo", "To do", "M4 12l5 5L20 6"],
  ["/diary", "Diary", "M6 3h12v18H6zM10 3v18"],
];

export function Shell({ mode, children }: { mode: Mode; children: React.ReactNode }) {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    // On iPhone the keyboard covers fixed bars, so tell the message box how high it is.
    const view = window.visualViewport;
    const fit = () => {
      const height = Math.max(0, Math.round(window.innerHeight - view!.height - view!.offsetTop));
      document.documentElement.style.setProperty("--keyboard", `${height}px`);
      document.documentElement.toggleAttribute("data-typing", height > 150); // hides the tabs to make room
    };
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    return () => { view?.removeEventListener("resize", fit); view?.removeEventListener("scroll", fit); };
  }, []);
  return <AppProvider mode={mode}><Frame>{children}</Frame></AppProvider>;
}

function Frame({ children }: { children: React.ReactNode }) {
  const { mode, locked } = useApp();
  const path = usePathname();
  const composer = path !== "/diary" && path !== "/settings";
  // Locked means gone: nothing private stays in the page, and no open window can block the button.
  if (locked === "locked") return <Unlock />;
  if (locked === "checking") return null;
  return (
    <div>
        {mode === "demo" && (
          <p className="bg-name px-4 py-2 text-center text-sm text-[#12382f]">
            Demo with made-up data, kept only in your browser. <Link href="/how-it-works" className="font-semibold underline underline-offset-4">How it works</Link>
          </p>
        )}
        <div className={`mx-auto max-w-3xl px-4 pt-[env(safe-area-inset-top)] sm:px-8 ${composer ? "pb-56" : "pb-32"}`}>
          <header className="flex items-center justify-between py-3">
            <span className="text-lg font-bold">Harian</span>
            <Link href="/settings" aria-label="Settings" aria-current={path === "/settings" ? "page" : undefined} className="-mr-2 flex size-11 items-center justify-center text-soft aria-[current]:text-ink">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
            </Link>
          </header>
          {children}
        </div>
        <div className="fixed inset-x-0 bottom-[var(--keyboard,0px)] z-10 border-t border-rule bg-paper">
          <ToastBar />
          {composer && <Composer />}
          <nav aria-label="Main" className="tabs mx-auto flex max-w-3xl pb-[env(safe-area-inset-bottom)]">
            {TABS.map(([href, name, d]) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
                className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs text-soft aria-[current]:font-semibold aria-[current]:text-ink">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={path === href ? 2.4 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
                {name}
              </Link>
            ))}
          </nav>
        </div>
    </div>
  );
}
