/** Shared handling for every API route: private mode only, our own pages only, and safe error messages. */
import { NextResponse } from "next/server";
import { z } from "zod";
import { Refused } from "./auth";
import { isPrivate, setting } from "./db";

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const MOST = 200_000;

export function route(run: (request: Request) => Promise<unknown>) {
  return async (request: Request): Promise<Response> => {
    if (!isPrivate()) return reply({ error: "Not found" }, 404);
    try {
      const result = await run(request);
      return result instanceof Response ? result : reply(result ?? { ok: true });
    } catch (e) {
      if (e instanceof Refused) return reply({ error: e.message }, e.status);
      if (e instanceof z.ZodError || e instanceof SyntaxError) return reply({ error: "Something in that wasn't filled in correctly." }, 400);
      console.error(e instanceof Error ? e.message : "Unknown error"); // never the message text or amounts
      return reply({ error: "Something went wrong. Try again." }, 500);
    }
  };
}

/** Reads a request from our own pages. Other websites can't send one, even with the cookie. */
export async function body(request: Request): Promise<unknown> {
  if (request.headers.get("origin") !== new URL(setting("APP_URL")).origin) throw new Refused("Not allowed", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new Refused("Not allowed", 415);
  const text = await request.text();
  if (text.length > MOST) throw new Refused("Too much at once", 413);
  return JSON.parse(text);
}
