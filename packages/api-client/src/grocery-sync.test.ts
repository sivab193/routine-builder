import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GrocerySync,
  type GroceryState,
  type SharedItem,
  type GroceryOperation,
} from "./grocery-sync";
test("a corrupt shared-list cache is preserved rather than overwritten by a background flush", async () => {
  const raw = "{broken";
  let stored = raw;
  const sync = new GrocerySync(
    "owner",
    {
      async getItem() {
        return stored;
      },
      async setItem(_k, v) {
        stored = v;
      },
    },
    {
      async pull() {
        return { lists: [], items: [] };
      },
      async apply() {
        throw Error("Should not reach server");
      },
    },
    () => {},
  );
  await assert.rejects(() => sync.load());
  await assert.rejects(() => sync.flush());
  assert.equal(stored, raw);
});
test("native shared grocery queue survives offline restart and retries a lost acknowledgement with the same ID", async () => {
  const memory = new Map<string, string>();
  const storage = {
    async getItem(k: string) {
      return memory.get(k) ?? null;
    },
    async setItem(k: string, v: string) {
      memory.set(k, v);
    },
  };
  let current: SharedItem = {
      id: "i",
      list_id: "l",
      name: "Rice",
      quantity: "1",
      category: "Pantry",
      checked: false,
      checked_by: null,
      revision: 1,
      deleted: false,
    },
    offline = true,
    lost = true;
  const receipts = new Map();
  let applications = 0;
  const transport = {
    async pull() {
      return { lists: [], items: [current] };
    },
    async apply(op: GroceryOperation) {
      if (offline) throw Error("offline");
      if (receipts.has(op.id)) return receipts.get(op.id);
      applications++;
      const result =
        op.revision === current.revision
          ? {
              status: "ok" as const,
              item: { ...current, ...op.data, revision: current.revision + 1 },
            }
          : { status: "conflict" as const, item: current };
      receipts.set(op.id, result);
      if (result.status === "ok") current = result.item;
      if (lost) {
        lost = false;
        throw Error("ack lost");
      }
      return result;
    },
  };
  let view: GroceryState | undefined;
  let sync = new GrocerySync("a", storage, transport, (s) => {
    view = s;
  });
  await sync.load();
  await sync.queue({
    id: "op",
    list: "l",
    item: "i",
    action: "check",
    revision: 1,
    data: { checked: true },
  });
  await assert.rejects(() => sync.flush());
  sync = new GrocerySync("a", storage, transport, (s) => {
    view = s;
  });
  await sync.load();
  assert.equal(view!.outbox.length, 1);
  offline = false;
  await assert.rejects(() => sync.flush());
  await sync.flush();
  assert.equal(applications, 1);
  assert.equal(view!.items[0].checked, true);
  assert.equal(view!.outbox.length, 0);
  await sync.queue({
    id: "stale",
    list: "l",
    item: "i",
    action: "check",
    revision: 1,
    data: { checked: false },
  });
  await sync.flush();
  assert.equal(view!.conflicts.length, 1);
  assert.equal(view!.items[0].checked, true);
  await sync.resolve("stale", "local", "retry");
  await sync.flush();
  assert.equal(view!.items[0].checked, false);
  assert.equal(view!.conflicts.length, 0);
  const other = new GrocerySync("b", storage, transport, (s) => {
    view = s;
  });
  await other.load();
  assert.equal(view!.outbox.length, 0);
  assert.equal(view!.items.length, 0);
});
