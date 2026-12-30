"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/try", "Try it"], ["/label", "Label"], ["/how-it-works", "How it works"]];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-wrap items-center gap-x-1 py-4 sm:py-6">
      <Link href="/" className="mr-auto flex min-h-11 items-center text-lg font-bold">Harian</Link>
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className="flex min-h-11 items-center px-2.5 text-[0.95rem] text-soft decoration-margin decoration-2 underline-offset-8 hover:text-ink aria-[current]:text-ink aria-[current]:underline">
          {label}
        </Link>
      ))}
    </nav>
  );
}
