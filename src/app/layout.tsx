import type { Metadata, Viewport } from "next";
import { Nav } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Harian: write it down, it knows what you mean", template: "%s | Harian" },
  description: "A small AI model, trained from zero, that reads everyday money messages in BM and English on your own device.",
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fafcfd" }, { media: "(prefers-color-scheme: dark)", color: "#10211d" }],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="mx-auto max-w-3xl px-4 pb-24 sm:px-8">
          <Nav />
          {children}
        </div>
      </body>
    </html>
  );
}
