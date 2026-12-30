/** Who may come in: one person, with a passkey (Face ID). */
import { createHash, timingSafeEqual } from "node:crypto";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { type Db, setting } from "./db";

const HOURS_12 = 12 * 60 * 60;
const RENEW_AFTER = 5 * 60;
const secure = () => setting("APP_URL").startsWith("https://");
// "__Host-" makes the browser refuse this cookie from any other address or without https.
export const cookieName = () => (secure() ? "__Host-harian" : "harian");

export class Refused extends Error {
  constructor(message: string, readonly status = 401) { super(message); }
}

const key = () => {
  const secret = setting("SESSION_SECRET");
  if (secret.length < 32) throw new Error("SESSION_SECRET is too short");
  return new TextEncoder().encode(secret);
};

/** Compares without giving away how much was right. */
export const sameText = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export async function makeSession(deviceId: string, now = Date.now()): Promise<string> {
  const seconds = Math.floor(now / 1000);
  return new SignJWT({ device: deviceId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(seconds)
    .setExpirationTime(seconds + HOURS_12).sign(key());
}

export async function readSession(token: string | undefined, now = Date.now()): Promise<{ device: string; age: number } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"], currentDate: new Date(now) });
    return typeof payload.device === "string" ? { device: payload.device, age: Math.floor(now / 1000) - payload.iat! } : null;
  } catch {
    return null;
  }
}

export async function startSession(deviceId: string) {
  (await cookies()).set(cookieName(), await makeSession(deviceId), {
    httpOnly: true, secure: secure(), sameSite: "strict", path: "/", maxAge: HOURS_12,
  });
}
export async function endSession() {
  (await cookies()).set(cookieName(), "", { httpOnly: true, secure: secure(), sameSite: "strict", path: "/", maxAge: 0 });
}

/** Every route that touches data calls this first. Using the app keeps it unlocked for another 12 hours. */
export async function requireOwner(db: Db): Promise<string> {
  const session = await readSession((await cookies()).get(cookieName())?.value);
  if (!session || !(await db<boolean>("device_touch", { id: session.device }))) throw new Refused("Unlock Harian first.");
  if (session.age > RENEW_AFTER) await startSession(session.device);
  return session.device;
}

const rpID = () => new URL(setting("APP_URL")).hostname;
const origin = () => new URL(setting("APP_URL")).origin;

async function checkCode(db: Db, code: string) {
  const right = setting("SETUP_CODE");
  if (right.length < 20) throw new Error("SETUP_CODE must be at least 20 characters");
  // Count first, so many guesses at once can't slip through.
  if (!(await db<boolean>("code_try"))) throw new Refused("Too many wrong codes. Try again in an hour.", 429);
  if (!sameText(code.trim(), right)) throw new Refused("That setup code is wrong.");
  await db("code_ok");
}

/** Adding a passkey needs the setup code, unless this device is already unlocked. */
export async function registerOptions(db: Db, code: string | undefined) {
  if (code !== undefined) await checkCode(db, code);
  else await requireOwner(db);
  const options = await generateRegistrationOptions({
    rpName: "Harian", rpID: rpID(), userName: "Harian", attestationType: "none",
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await db("challenge_new", { challenge: options.challenge, kind: "register" });
  return options;
}

export async function registerFinish(db: Db, response: RegistrationResponseJSON, name: string): Promise<string> {
  const result = await verifyRegistrationResponse({
    response, expectedOrigin: origin(), expectedRPID: rpID(), requireUserVerification: true,
    expectedChallenge: (challenge) => db<boolean>("challenge_take", { challenge, kind: "register" }),
  }).catch(() => null);
  if (!result?.verified) throw new Refused("That didn't work. Start again.");
  const { credential } = result.registrationInfo;
  return db<string>("device_add", {
    name, credential_id: credential.id, public_key: Buffer.from(credential.publicKey).toString("base64url"), counter: credential.counter,
  });
}

export async function unlockOptions(db: Db) {
  const options = await generateAuthenticationOptions({ rpID: rpID(), userVerification: "required" });
  await db("challenge_new", { challenge: options.challenge, kind: "unlock" });
  return options;
}

export async function unlockFinish(db: Db, response: AuthenticationResponseJSON): Promise<string> {
  const no = new Refused("This passkey doesn't open Harian.");
  const device = await db<{ id: string; credential_id: string; public_key: string; counter: number } | null>(
    "device_find", { credential_id: String(response?.id ?? "") });
  if (!device) throw no;
  const result = await verifyAuthenticationResponse({
    response, expectedOrigin: origin(), expectedRPID: rpID(), requireUserVerification: true,
    expectedChallenge: (challenge) => db<boolean>("challenge_take", { challenge, kind: "unlock" }),
    credential: { id: device.credential_id, publicKey: new Uint8Array(Buffer.from(device.public_key, "base64url")), counter: Number(device.counter) },
  }).catch(() => null);
  if (!result?.verified) throw no;
  await db("device_touch", { id: device.id, counter: result.authenticationInfo.newCounter });
  return device.id;
}
