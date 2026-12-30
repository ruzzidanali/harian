"use client";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useState } from "react";
import { post } from "@/store/api";
import { message, useApp } from "./context";

/** The phone's own wording for these is not helpful, so use ours. */
const explain = (e: unknown) =>
  e instanceof Error && ["NotAllowedError", "AbortError"].includes(e.name) ? "Face ID was cancelled or took too long. Try again." : message(e);

export async function addPasskey(name: string, code?: string) {
  const optionsJSON = (await post("/api/auth", { do: "register-start", code })) as Parameters<typeof startRegistration>[0]["optionsJSON"];
  await post("/api/auth", { do: "register-finish", response: await startRegistration({ optionsJSON }), name });
}

export function Unlock() {
  const { setLocked } = useApp();
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try { await work(); setLocked("open"); } catch (e) { setError(explain(e)); }
    setBusy(false);
  }
  const unlock = () => run(async () => {
    const optionsJSON = (await post("/api/auth", { do: "unlock-start" })) as Parameters<typeof startAuthentication>[0]["optionsJSON"];
    await post("/api/auth", { do: "unlock-finish", response: await startAuthentication({ optionsJSON }) });
  });

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <h1 className="text-5xl font-bold tracking-tight">Harian</h1>
      {setup ? (
        <form className="mt-8" onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void run(() => addPasskey(String(form.get("device")), String(form.get("code"))));
        }}>
          <label className="block font-semibold" htmlFor="code">Setup code</label>
          <input id="code" name="code" type="password" required autoComplete="off" className="field mt-1" />
          <label className="mt-5 block font-semibold" htmlFor="device">Name this device</label>
          <input id="device" name="device" required maxLength={60} defaultValue="My iPhone" className="field mt-1" />
          <button className="btn mt-6 w-full" disabled={busy}>{busy ? "One moment…" : "Set up Face ID"}</button>
        </form>
      ) : (
        <button type="button" className="btn mt-8 w-full text-lg" disabled={busy} onClick={unlock}>{busy ? "One moment…" : "Unlock with Face ID"}</button>
      )}
      <p role="alert" className="mt-4 min-h-12">{error}</p>
      <button type="button" className="min-h-11 self-start underline underline-offset-4" onClick={() => { setSetup(!setup); setError(""); }}>
        {setup ? "Back to unlock" : "Set up this device"}
      </button>
    </main>
  );
}
