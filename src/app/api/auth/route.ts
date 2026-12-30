import { z } from "zod";
import { endSession, registerFinish, registerOptions, requireOwner, startSession, unlockFinish, unlockOptions } from "@/server/auth";
import { db } from "@/server/db";
import { body, route } from "@/server/route";

const response = z.looseObject({ id: z.string().max(2000) });
const step = z.discriminatedUnion("do", [
  z.object({ do: z.literal("status") }),
  z.object({ do: z.literal("lock") }),
  z.object({ do: z.literal("unlock-start") }),
  z.object({ do: z.literal("unlock-finish"), response }),
  z.object({ do: z.literal("register-start"), code: z.string().max(200).optional() }),
  z.object({ do: z.literal("register-finish"), response, name: z.string().trim().min(1).max(60) }),
]);

export const POST = route(async (request) => {
  const s = step.parse(await body(request));
  switch (s.do) {
    case "status": await requireOwner(db); return { ok: true };
    case "lock": await endSession(); return { ok: true };
    case "unlock-start": return unlockOptions(db);
    case "unlock-finish": await startSession(await unlockFinish(db, s.response as never)); return { ok: true };
    case "register-start": return registerOptions(db, s.code);
    case "register-finish": await startSession(await registerFinish(db, s.response as never, s.name)); return { ok: true };
  }
});
