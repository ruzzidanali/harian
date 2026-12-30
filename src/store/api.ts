/** The private store: asks our own server, which asks the database. */
import type { Op } from "./schema";
import type { Store } from "./types";

export class LockedError extends Error {}
/** We never heard back, so the change may or may not have happened. */
export class UnsureError extends Error {}

export async function post(url: string, body: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new UnsureError("No reply. Check your connection.");
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401) throw new LockedError(data?.error ?? "Locked");
  if (res.status >= 500) throw new UnsureError(data?.error ?? "No reply. Try again.");
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data;
}

export function apiStore(onLocked: () => void, onUsed: () => void = () => {}): Store {
  const call = async <T>(op: Op, args: object = {}): Promise<T> => {
    try {
      const { result } = (await post("/api/store", { op, args })) as { result: T };
      onUsed();
      return result;
    } catch (e) {
      if (e instanceof LockedError) onLocked();
      throw e;
    }
  };
  return {
    money: (from, to) => call("money", { from, to }),
    bills: () => call("bills"),
    tasks: () => call("tasks"),
    diary: (from, to) => call("diary", { from, to }),
    saveMessage: (m) => call("save_message", m),
    undoMessage: (id) => call("undo_message", { id }),
    payBill: (p) => call("pay_bill", p),
    put: (table, row) => call("put", { table, row }),
    remove: (table, id) => call("remove", { table, id }),
    exportAll: () => call("export"),
  };
}
