import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { testDb } from "./testDb";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined), set: (n: string, v: string) => void jar.set(n, v) }),
}));
const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("./db", async (original) => ({ ...(await original<object>()), db: (...a: unknown[]) => (holder.db as (...x: unknown[]) => unknown)(...a) }));

const auth = await import("./auth");
let t: Awaited<ReturnType<typeof testDb>>;
const CODE = "a-long-setup-code-for-tests";
beforeAll(async () => {
  t = await testDb();
  holder.db = t.db;
  Object.assign(process.env, { APP_MODE: "private", APP_URL: "https://harian.test", SESSION_SECRET: "s".repeat(40), SETUP_CODE: CODE, REMIND_SECRET: "remind-secret" });
});
beforeEach(async () => { jar.clear(); await t.pg.exec("update setup_guard set tries = 0; delete from devices; delete from challenges"); process.env.APP_MODE = "private"; });
const addDevice = () => t.db<string>("device_add", { name: "iPhone", credential_id: "c", public_key: "k", counter: 0 });
const NAME = "__Host-harian";

it("accepts only a fresh, untouched session on a known device", async () => {
  const device = await addDevice();
  jar.set(NAME, await auth.makeSession(device));
  expect(await auth.requireOwner(t.db)).toBe(device);
  const good = jar.get(NAME)!;
  for (const bad of ["", "x", good.slice(0, -3) + "abc", await auth.makeSession("00000000-0000-4000-8000-000000000000"), await auth.makeSession(device, Date.now() - 12 * 3600_000 - 1000)]) {
    jar.set(NAME, bad);
    await expect(auth.requireOwner(t.db)).rejects.toThrow("Unlock");
  }
  jar.set(NAME, good);
  await t.db("device_remove", { id: device });
  await expect(auth.requireOwner(t.db)).rejects.toThrow("Unlock");
});

it("stays unlocked while in use", async () => {
  const device = await addDevice();
  const old = await auth.makeSession(device, Date.now() - 3600_000);
  jar.set(NAME, old);
  await auth.requireOwner(t.db);
  expect(jar.get(NAME)).not.toBe(old);
});

it("locks setup after 5 wrong codes, even for the right one", async () => {
  await expect(auth.registerOptions(t.db, undefined)).rejects.toThrow("Unlock");
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => auth.registerOptions(t.db, "wrong")));
  const messages = results.map((r) => (r.status === "rejected" ? String(r.reason.message) : "ok"));
  expect(messages.filter((m) => m.includes("code is wrong"))).toHaveLength(5);
  await expect(auth.registerOptions(t.db, CODE)).rejects.toThrow("Too many");
  await t.pg.exec("update setup_guard set window_start = now() - interval '61 minutes'");
  expect(await auth.registerOptions(t.db, CODE)).toHaveProperty("challenge");
});

it("uses each request once, for its own purpose, within 5 minutes", async () => {
  const { challenge } = await auth.unlockOptions(t.db);
  expect(await t.db("challenge_take", { challenge, kind: "register" })).toBe(false);
  expect(await t.db("challenge_take", { challenge, kind: "unlock" })).toBe(true);
  expect(await t.db("challenge_take", { challenge, kind: "unlock" })).toBe(false);
  const late = (await auth.unlockOptions(t.db)).challenge;
  await t.pg.exec("update challenges set expires_at = now() - interval '1 second'");
  expect(await t.db("challenge_take", { challenge: late, kind: "unlock" })).toBe(false);
});

const files = (readdirSync("src/app/api", { recursive: true }) as string[]).filter((f) => f.endsWith("route.ts"));
const ask = (path: string, over: RequestInit = {}) =>
  new Request(`https://harian.test/api/${path}`, { method: "POST", headers: { origin: "https://harian.test", "content-type": "application/json" }, body: '{"op":"export","args":{}}', ...over });
const modules = (import.meta as unknown as { glob(p: string): Record<string, () => Promise<object>> }).glob("../app/api/**/route.ts");
const handlers = async (f: string) => Object.values(await modules[`../app/api/${f}`]()).filter((h) => typeof h === "function") as ((r: Request) => Promise<Response>)[];

it("knows every route", () => expect(files.sort()).toEqual(["auth/route.ts", "devices/route.ts", "model/[file]/route.ts", "push/route.ts", "remind/route.ts", "store/route.ts"]));

it.each(files)("%s says no without a passkey, and doesn't exist in the demo", async (f) => {
  for (const h of await handlers(f)) {
    const res = await h(ask(f, f.startsWith("auth") ? { body: '{"do":"status"}' } : {}));
    expect(res.status).toBe(401);
    process.env.APP_MODE = "demo";
    expect((await h(ask(f))).status).toBe(404);
    delete process.env.APP_MODE;
    expect((await h(ask(f))).status).toBe(404);
    process.env.APP_MODE = "private";
  }
});

it("refuses other websites, wrong types and bad data", async () => {
  const [store] = await handlers("store/route.ts");
  jar.set(NAME, await auth.makeSession(await addDevice()));
  expect((await store(ask("store"))).status).toBe(200);
  expect((await store(ask("store", { headers: { origin: "https://evil.test", "content-type": "application/json" } }))).status).toBe(403);
  expect((await store(ask("store", { headers: { "content-type": "application/json" } }))).status).toBe(403);
  expect((await store(ask("store", { headers: { origin: "https://harian.test", "content-type": "text/plain" } }))).status).toBe(415);
  for (const b of ["{", '{"op":"device_add","args":{}}', '{"op":"money","args":{"from":"x"}}', '{"op":"constructor"}'])
    expect((await store(ask("store", { body: b }))).status, b).toBe(400);
});

it("keeps secrets out of the browser's code", () => {
  const all = (readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes("test"));
  for (const f of all) {
    const code = readFileSync(`src/${f}`, "utf8");
    expect(code, f).not.toMatch(/NEXT_PUBLIC_/);
    if (code.startsWith('"use client"')) expect(code, f).not.toMatch(/@\/server\//);
  }
});
