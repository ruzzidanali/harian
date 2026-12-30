import { z } from "zod";
import { requireOwner } from "@/server/auth";
import { db } from "@/server/db";
import { body, route } from "@/server/route";
import { args, type Op } from "@/store/schema";

const envelope = z.object({ op: z.enum(Object.keys(args) as [Op, ...Op[]]), args: z.unknown() });

export const POST = route(async (request) => {
  await requireOwner(db);
  const { op, args: given } = envelope.parse(await body(request));
  return { result: await db(op, args[op].parse(given ?? {})) };
});
