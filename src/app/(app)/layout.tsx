import type { Metadata } from "next";
import { Shell } from "@/components/app/Shell";
import { isPrivate } from "@/server/db";

export const metadata: Metadata = isPrivate() ? { robots: { index: false, follow: false } } : {};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell mode={isPrivate() ? "private" : "demo"}>{children}</Shell>;
}
