import { z } from "zod";
import { requireOwner } from "@/server/auth";
import { db, setting } from "@/server/db";
import { isPushService, sendAll, testNote } from "@/server/push";
import { body, route } from "@/server/route";

const step = z.discriminatedUnion("do", [
  z.object({ do: z.literal("key") }),
  z.object({ do: z.literal("off") }),
  z.object({
    do: z.literal("on"),
    push: z.object({
      endpoint: z.url().max(2000).refine(isPushService),
      keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
    }),
  }),
]);

export const POST = route(async (request) => {
  const id = await requireOwner(db);
  const s = step.parse(await body(request));
  if (s.do === "key") return { key: setting("VAPID_PUBLIC_KEY") };
  await db("push_set", { id, push: s.do === "on" ? s.push : null });
  return { sent: s.do === "on" ? await sendAll(db, testNote, undefined, id) : 0 };
});
