import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  flattenWorkspace,
  assembleWorkspace,
  type State,
  type SyncRow,
  type SyncOperation,
  type SyncMetadata,
} from "@routine/core";
import { RecordSync, type SyncTransport } from "./record-sync";
import { registerDeviceSync, pauseDeviceSync } from "./device-sync";
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
class Server implements SyncTransport {
  rows: Record<string, SyncRow> = {};
  receipts = new Map<string, { status: "ok" | "conflict"; row: SyncRow }>();
  offline = false;
  loseAck = false;
  async pull() {
    if (this.offline) throw Error("offline");
    return Object.values(clone(this.rows));
  }
  async initialize(records: Record<string, unknown>) {
    if (Object.keys(this.rows).length) throw Error("already initialized");
    for (const [key, value] of Object.entries(records))
      this.rows[key] = { key, value: clone(value), revision: 1, change_seq: 1 };
  }
  async apply(op: SyncOperation) {
    if (this.offline) throw Error("offline");
    const previous = this.receipts.get(op.id);
    if (previous) return clone(previous);
    const current = this.rows[op.key] ?? {
      key: op.key,
      value: null,
      revision: 0,
      change_seq: 0,
    };
    const result: { status: "ok" | "conflict"; row: SyncRow } =
      current.revision !== op.expectedRevision
        ? { status: "conflict", row: clone(current) }
        : {
            status: "ok",
            row: {
              key: op.key,
              value: clone(op.value),
              revision: current.revision + 1,
              change_seq: current.change_seq + 1,
            },
          };
    if (result.status === "ok") this.rows[op.key] = result.row;
    this.receipts.set(op.id, clone(result));
    if (this.loseAck) {
      this.loseAck = false;
      throw Error("lost acknowledgement");
    }
    return clone(result);
  }
}
function client(server: Server) {
  let state = initialState(),
    meta: SyncMetadata | null = null;
  const storage = new Map<string, string>();
  const engine = new RecordSync(
    "owner",
    {
      async getItem(k) {
        return storage.get(k) ?? null;
      },
      async setItem(k, v) {
        storage.set(k, v);
      },
    },
    server,
    () => crypto.randomUUID(),
    (s) => {
      state = s;
    },
    (m) => {
      meta = m;
    },
  );
  return {
    engine,
    storage,
    get state() {
      return state;
    },
    set state(s: State) {
      state = s;
    },
    get meta() {
      return meta!;
    },
  };
}
test("record serialization roundtrips defaults, ordering, recipe and tracker entries", () => {
  const s = initialState();
  s.lists[0].items = [
    { id: "z", name: "Milk", quantity: "1", category: "Dairy", checked: false },
    {
      id: "a",
      name: "Rice",
      quantity: "1",
      category: "Pantry",
      checked: false,
    },
  ];
  const flat = flattenWorkspace(s),
    rows = Object.fromEntries(
      Object.entries(flat)
        .reverse()
        .map(([key, value]) => [
          key,
          { key, value, revision: 1, change_seq: 1 },
        ]),
    );
  assert.deepEqual(assembleWorkspace(rows), s);
});
test("two offline devices merge different grocery check-offs without overwriting", async () => {
  const server = new Server(),
    a = client(server),
    b = client(server);
  a.state.lists[0].items = [
    {
      id: "one",
      name: "Milk",
      quantity: "1",
      category: "Dairy",
      checked: false,
    },
    {
      id: "two",
      name: "Rice",
      quantity: "1",
      category: "Pantry",
      checked: false,
    },
  ];
  await a.engine.connect(a.state, false);
  await b.engine.connect(b.state, true);
  a.state.lists[0].items[0].checked = true;
  b.state.lists[0].items[1].checked = true;
  await a.engine.observe(a.state);
  await b.engine.observe(b.state);
  await a.engine.flush();
  await b.engine.flush();
  await a.engine.flush();
  assert.ok(a.state.lists[0].items.every((i) => i.checked));
  assert.ok(b.state.lists[0].items.every((i) => i.checked));
  assert.equal(a.meta.conflicts.length, 0);
  assert.equal(b.meta.conflicts.length, 0);
});
test("conflicts retain both values until an explicit resolution", async () => {
  const server = new Server(),
    a = client(server),
    b = client(server);
  await a.engine.connect(a.state, false);
  await b.engine.connect(b.state, true);
  a.state.profile.name = "Device A";
  b.state.profile.name = "Device B";
  await a.engine.observe(a.state);
  await b.engine.observe(b.state);
  await a.engine.flush();
  await b.engine.flush();
  assert.equal(b.meta.conflicts.length, 1);
  assert.equal(b.state.profile.name, "Device B");
  a.state.water["2026-12-29"] = 250;
  await a.engine.observe(a.state);
  await a.engine.flush();
  await b.engine.flush();
  assert.equal(b.state.profile.name, "Device B");
  await b.engine.resolve("settings/profile", "remote");
  assert.equal(b.state.profile.name, "Device A");
});
test("lost acknowledgement retries the same idempotent operation and durable outbox survives offline", async () => {
  const server = new Server(),
    a = client(server);
  await a.engine.connect(a.state, false);
  a.state.water["2026-12-29"] = 250;
  await a.engine.observe(a.state);
  server.offline = true;
  await assert.rejects(() => a.engine.flush());
  assert.equal(a.meta.outbox.length, 1);
  server.offline = false;
  server.loseAck = true;
  await assert.rejects(() => a.engine.flush());
  await a.engine.flush();
  assert.equal(server.rows["water/2026-12-29"].revision, 1);
  assert.equal(a.meta.outbox.length, 0);
});
test("deletions produce tombstones and do not resurrect on another device", async () => {
  const server = new Server(),
    a = client(server),
    b = client(server);
  await a.engine.connect(a.state, false);
  await b.engine.connect(b.state, true);
  a.state.blocks = a.state.blocks.filter((x) => x.id !== "focus");
  await a.engine.observe(a.state);
  await a.engine.flush();
  await b.engine.flush();
  assert.ok(!b.state.blocks.some((x) => x.id === "focus"));
  assert.equal(server.rows["blocks/focus"].value, null);
});
test("device replacement pauses sync before a local reset can enqueue deletions", async () => {
  const server = new Server(),
    a = client(server);
  await a.engine.connect(a.state, false);
  const before = clone(server.rows);
  const unregister = registerDeviceSync(() => a.engine.pause());
  await pauseDeviceSync();
  await a.engine.observe(initialState());
  await a.engine.flush();
  assert.equal(a.meta.enabled, false);
  assert.deepEqual(server.rows, before);
  unregister();
});
