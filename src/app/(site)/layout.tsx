import { Nav } from "@/components/Nav";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl px-4 pb-24 sm:px-8"><Nav />{children}</div>;
}
