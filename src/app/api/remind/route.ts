import { todayInMalaysia } from "@/brain/date";
import { Refused, sameText } from "@/server/auth";
import { db, setting } from "@/server/db";
import { morningNote, nightNote, sendAll } from "@/server/push";
import { route } from "@/server/route";

export const maxDuration = 30;

/** Called by the database's timer, with a secret instead of a passkey. */
export const POST = route(async (request) => {
  if (!sameText(request.headers.get("authorization") ?? "", `Bearer ${setting("REMIND_SECRET")}`)) throw new Refused("Not allowed");
  const when = new URL(request.url).searchParams.get("when");
  if (when !== "morning" && when !== "night") throw new Refused("Not found", 404);
  const note = when === "night" ? nightNote : morningNote(await db("due_counts", { today: todayInMalaysia() }));
  return { sent: note ? await sendAll(db, note) : 0 };
});
