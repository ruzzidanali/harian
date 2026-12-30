import { z } from "zod";
import { requireOwner } from "@/server/auth";
import { db } from "@/server/db";
import { body, route } from "@/server/route";

export const POST = route(async (request) => {
  const here = await requireOwner(db);
  const { remove } = z.object({ remove: z.uuid().optional() }).parse(await body(request));
  if (remove) await db("device_remove", { id: remove });
  return { here, devices: await db("devices") };
});
