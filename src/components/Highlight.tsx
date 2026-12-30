"use client";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Fragment, useRef } from "react";
import type { Detail } from "@/brain/read";

gsap.registerPlugin(useGSAP);

function Mark({ part, children }: { part: string; children: string }) {
  const ref = useRef<HTMLElement>(null);
  // The pen sweeps across when a word is first marked.
  useGSAP(() => {
    gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from(ref.current, { backgroundSize: "0% 100%", duration: 0.35, ease: "power2.out" });
    });
  }, []);
  return <mark ref={ref} className={`mark mark-${part}`}>{children}<span className="sr-only"> ({part.toLowerCase()})</span></mark>;
}

/** The message with the brain's marks, neighbouring words with the same label joined. */
export function Highlight({ item }: { item: Detail }) {
  const runs: { part: string; start: number; end: number }[] = [];
  for (const w of item.words) {
    const part = w.tag === "O" ? "" : w.tag.slice(2);
    const last = runs.at(-1);
    if (part && last?.part === part) last.end = w.end;
    else runs.push({ part, start: w.start, end: w.end });
  }
  let at = 0;
  return (
    <>
      {runs.map((r, i) => {
        const gap = item.text.slice(at, r.start);
        at = r.end;
        const words = item.text.slice(r.start, r.end);
        return <Fragment key={`${i}-${r.part}`}>{gap}{r.part ? <Mark part={r.part}>{words}</Mark> : words}</Fragment>;
      })}
      {item.text.slice(at)}
    </>
  );
}
