/** The only door to the database. Every call runs one of the h_ functions in supabase/001_harian.sql. */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Db = <T = unknown>(name: string, p?: object) => Promise<T>;

export const isPrivate = () => process.env.APP_MODE === "private";

export function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

let client: SupabaseClient | undefined;
export const supabase = () =>
  (client ??= createClient(setting("SUPABASE_URL"), setting("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  }));

export const db: Db = async (name, p = {}) => {
  const { data, error } = await supabase().rpc(`h_${name}`, { p });
  if (error) throw new Error(`Database: ${error.code ?? ""} ${error.message}`);
  return data;
};
