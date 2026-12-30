import { requireOwner, Refused } from "@/server/auth";
import { db, supabase } from "@/server/db";
import { route } from "@/server/route";

/** The model trained on your own messages, if you have uploaded one. Only for you. */
export const GET = route(async (request) => {
  await requireOwner(db);
  const file = new URL(request.url).pathname.split("/").at(-1);
  if (file !== "mine.json" && file !== "mine.bin") throw new Refused("Not found", 404);
  const { data } = await supabase().storage.from("model").download(file);
  if (!data) throw new Refused("No model uploaded yet", 404);
  return new Response(data.stream(), {
    headers: { "Content-Type": file.endsWith("json") ? "application/json" : "application/octet-stream", "Cache-Control": "private, no-store" },
  });
});
