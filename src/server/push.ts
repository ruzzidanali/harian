/** Notifications. They never contain names or amounts, because anyone can see a lock screen. */
import { type PushSubscription, sendNotification } from "web-push";
import { type Db, setting } from "./db";

export type Note = { title: string; body: string; url: string };

export function morningNote({ bills, tasks }: { bills: number; tasks: number }): Note | null {
  const parts = [
    bills ? `${bills} bill${bills === 1 ? "" : "s"} due` : "",
    tasks ? `${tasks} thing${tasks === 1 ? "" : "s"} to do` : "",
  ].filter(Boolean);
  return parts.length ? { title: "Good morning", body: `${parts.join(", ")} today.`, url: "/" } : null;
}
export const nightNote: Note = { title: "Harian", body: "What did you do today?", url: "/diary?write=1" };
export const testNote: Note = { title: "Harian", body: "Notifications are working.", url: "/settings" };

// Only real notification services, so a stolen session can't make our server call other addresses.
const SERVICES = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
export const isPushService = (url: string) => SERVICES.test(url);

type Send = (to: PushSubscription, body: string) => Promise<unknown>;
const real: Send = (to, body) =>
  sendNotification(to, body, {
    TTL: 3 * 60 * 60, timeout: 10_000,
    vapidDetails: { subject: setting("APP_URL"), publicKey: setting("VAPID_PUBLIC_KEY"), privateKey: setting("VAPID_PRIVATE_KEY") },
  });

export async function sendAll(db: Db, note: Note, send: Send = real, only?: string) {
  const list = (await db<{ id: string; push: PushSubscription }[]>("push_list")).filter((d) => !only || d.id === only);
  let sent = 0;
  await Promise.all(list.map(async (d) => {
    try {
      await send(d.push, JSON.stringify(note));
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db("push_set", { id: d.id, push: null }); // the phone unsubscribed
      else console.error(`Notification failed: ${status ?? "no answer"}`);
    }
  }));
  return sent;
}
