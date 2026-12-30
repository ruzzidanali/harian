import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Harian", template: "%s | Harian" },
  description: "Money, bills, things to do and a diary, from one short message. Read by a small AI model on your own device.",
  appleWebApp: { capable: true, title: "Harian", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fafcfd" }, { media: "(prefers-color-scheme: dark)", color: "#10211d" }],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
