import type { Metadata } from "next";
import { Try } from "@/components/Try";
export const metadata: Metadata = { title: "Try the model" };
export default function Page() { return <Try />; }
