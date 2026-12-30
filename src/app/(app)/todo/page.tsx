import type { Metadata } from "next";
import { Todo } from "@/components/app/Todo";
export const metadata: Metadata = { title: "To do" };
export default function Page() { return <Todo />; }
