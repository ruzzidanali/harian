// Stands in for Supabase in the browser tests: a real Postgres in memory, with the real SQL file.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";

const pg = new PGlite();
await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to service_role;
  create schema storage; create table storage.buckets (id text primary key, name text, public boolean);`);
await pg.exec(readFileSync("supabase/001_harian.sql", "utf8"));
await pg.exec("set role service_role");

createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  const send = (status, value) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
  if (req.url === "/ready") return send(200, {});
  if (req.headers.apikey !== "test-secret-key") return send(401, { message: "wrong key" });
  const name = req.url.match(/^\/rest\/v1\/rpc\/(h_[a-z_]+)$/)?.[1];
  if (!name) return send(404, { message: "not found" });
  try {
    const { rows } = await pg.query(`select public.${name}($1::jsonb) as r`, [JSON.stringify(JSON.parse(body).p)]);
    send(200, rows[0].r);
  } catch (e) { send(400, { code: e.code, message: e.message }); }
}).listen(3125, () => console.log("ready"));
