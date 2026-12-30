/** For tests: a real Postgres running in memory, with the real SQL file. */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Db } from "./db";

export async function testDb() {
  const pg = new PGlite();
  await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean);
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  await pg.exec(readFileSync("supabase/001_harian.sql", "utf8"));
  await pg.exec("set role service_role");
  const db: Db = async (name, p = {}) => {
    if (!/^[a-z_]+$/.test(name)) throw new Error("bad name");
    const { rows } = await pg.query<{ r: unknown }>(`select public.h_${name}($1::jsonb) as r`, [JSON.stringify(p)]);
    return rows[0].r as never;
  };
  return { pg, db };
}
