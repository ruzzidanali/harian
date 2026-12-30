import type { Metadata } from "next";
import { Diary } from "@/components/app/Diary";
export const metadata: Metadata = { title: "Diary" };
export default function Page() { return <Diary />; }
