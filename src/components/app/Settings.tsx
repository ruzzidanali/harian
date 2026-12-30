"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toExamples } from "@/lib/corrections";
import { download, exportZip } from "@/lib/export";
import { post } from "@/store/api";
import type { demoStore } from "@/store/demo";
import { message, useApp } from "./context";
import { Sub, Title } from "./parts";

export function Settings() {
  const { mode, store, today, say, change, brain } = useApp();
  const attempt = (run: () => Promise<unknown>) => run().catch((e) => say(message(e), true));

  return (
    <main>
      <Title>Settings</Title>
      {mode === "private" ? <Private /> : (
        <>
          <Sub>Demo</Sub>
          <p className="mt-1 max-w-[52ch] text-soft">The real app is private and unlocks with Face ID. This copy has made-up data and no connection to it.</p>
          <button type="button" className="btn-line mt-3" onClick={() => change(async () => (store as ReturnType<typeof demoStore>).reset(), { text: "Demo started again" })}>Start the demo again</button>
        </>
      )}

      <Sub>Your data</Sub>
      <p className="mt-1 max-w-[52ch] text-soft">Everything as spreadsheets, plus one file with all of it.</p>
      <button type="button" className="btn-line mt-3" onClick={() => attempt(async () => download(`harian-${today}.zip`, exportZip(await store.exportAll()) as BlobPart, "application/zip"))}>Download everything</button>

      <Sub>The model</Sub>
      <p className="mt-1 max-w-[52ch] text-soft">What you save teaches it. Download this file to train a better one on your own PC. It contains your messages, so keep it private.</p>
      <button type="button" className="btn-line mt-3" onClick={() => attempt(async () => {
        const rows = toExamples(await store.exportAll());
        if (!rows.length) return say("Nothing to learn from yet. Save a few messages first.");
        download("corrections.jsonl", rows.map((r) => `${JSON.stringify(r)}\n`).join(""), "application/jsonl");
      })}>Download corrections</button>
      <p className="mt-4 text-soft">Using model {brain?.version ?? "…"}. <Link href="/how-it-works" className="inline-flex min-h-11 items-center underline underline-offset-4">How it works</Link></p>
    </main>
  );
}

type Device = { id: string; name: string; last_used: string; notifies: boolean };

function Private() {
  const { say, setLocked } = useApp();
  const [here, setHere] = useState("");
  const [devices, setDevices] = useState<Device[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (args: object = {}) => {
    const r = (await post("/api/devices", args)) as { here: string; devices: Device[] };
    setHere(r.here);
    setDevices(r.devices);
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try { await work(); } catch (e) { say(message(e), true); }
    setBusy(false);
  };
  const on = devices.find((d) => d.id === here)?.notifies ?? false;

  async function turnOn() {
    if (!("PushManager" in window) || !("serviceWorker" in navigator))
      throw new Error("On iPhone, first tap Share, then Add to Home Screen, and open Harian from there.");
    if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked. Allow them for Harian in your phone’s Settings.");
    const { key } = (await post("/api/push", { do: "key" })) as { key: string };
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe(); // an old one may use another key
    const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).toJSON();
    const { sent } = (await post("/api/push", { do: "on", push: { endpoint: sub.endpoint, keys: sub.keys } })) as { sent: number };
    await load();
    say(sent ? "On. A test notification is on its way." : "Turned on, but the test could not be sent. Check the keys in Vercel.", !sent);
  }

  return (
    <>
      <Sub>Reminders</Sub>
      <p className="mt-1 max-w-[52ch] text-soft">What’s due at 7:30 am, and a diary question at 10 pm. They never show names or amounts.</p>
      <button type="button" className="btn-line mt-3" disabled={busy || !here} onClick={() => run(on ? async () => { await post("/api/push", { do: "off" }); await load(); } : turnOn)}>
        {on ? "Turn off on this device" : "Turn on"}
      </button>

      <Sub>Devices that can unlock Harian</Sub>
      <ul className="mt-1">
        {devices.map((d) => (
          <li key={d.id} className="flex min-h-14 items-center gap-3 border-b border-rule">
            <span className="flex-1">{d.name}<span className="block text-sm text-soft">{d.id === here ? "This device" : `Last used ${new Date(d.last_used).toLocaleDateString("en-GB")}`}</span></span>
            {d.id !== here && <button type="button" className="min-h-11 px-2 underline underline-offset-4" disabled={busy} aria-label={`Remove ${d.name}`}
              onClick={() => { if (window.confirm(`Stop ${d.name} from unlocking Harian?`)) void run(() => load({ remove: d.id })); }}>Remove</button>}
          </li>
        ))}
      </ul>
      <p className="mt-2 max-w-[52ch] text-soft">To add one, open Harian on it and choose “Set up this device”.</p>

      <button type="button" className="btn mt-6" disabled={busy} onClick={() => run(async () => { await post("/api/auth", { do: "lock" }); setLocked("locked"); })}>Lock now</button>
    </>
  );
}
