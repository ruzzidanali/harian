import { expect, it } from "vitest";
import { isPushService, morningNote, nightNote, sendAll } from "./push";

it("says nothing when nothing is due", () => expect(morningNote({ bills: 0, tasks: 0 })).toBeNull());
it("counts, but never shows names or amounts", () => {
  expect(morningNote({ bills: 2, tasks: 1 })!.body).toBe("2 bills due, 1 thing to do today.");
  for (const n of [morningNote({ bills: 2, tasks: 1 })!, nightNote]) expect(JSON.stringify(n)).not.toMatch(/rm/i);
});
it("forgets phones that unsubscribed, and keeps going", async () => {
  const calls: unknown[] = [];
  const db = async (name: string, p?: object) => (name === "push_list" ? ["gone", "ok", "busy"].map((id) => ({ id, push: { endpoint: id } })) : (calls.push(p), true)) as never;
  const sent = await sendAll(db, nightNote, async (to) => {
    if (to.endpoint === "gone") throw { statusCode: 410 };
    if (to.endpoint === "busy") throw { statusCode: 503 };
  });
  expect(sent).toBe(1);
  expect(calls).toEqual([{ id: "gone", push: null }]);
});
it("sends only to real notification services", () => {
  for (const ok of ["https://web.push.apple.com/abc", "https://fcm.googleapis.com/fcm/send/x", "https://wns2-sg2p.notify.windows.com/w/?token=1"]) expect(isPushService(ok), ok).toBe(true);
  for (const no of ["https://evil.test/push.apple.com/", "http://web.push.apple.com/a", "https://apple.com.evil.test/", "https://evilpush.apple.com.x/", "http://169.254.169.254/"]) expect(isPushService(no), no).toBe(false);
});
