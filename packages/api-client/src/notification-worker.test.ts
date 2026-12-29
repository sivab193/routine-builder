import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dispatchReminders,
  DeliveryFailure,
  type DeliveryJob,
} from "./notification-worker";
const job: DeliveryJob = {
  id: "job",
  owner_id: "owner",
  channel: "email",
  dedupe_key: "key",
  attempts: 1,
  payload: {
    title: "Read",
    body: "A little time",
    kind: "routine",
    deepLink: "/?screen=today",
  },
};
function store(
  jobs: DeliveryJob[],
  enabled = true,
  quiet = ["22:00", "08:00"],
) {
  const updates: Record<string, unknown>[] = [];
  return {
    updates,
    async claim() {
      const next = jobs.splice(0);
      return next;
    },
    async preference() {
      return {
        timezone: "UTC",
        quiet_start: quiet[0],
        quiet_end: quiet[1],
        preferences: { routine: enabled },
      };
    },
    async update(_id: string, patch: Record<string, unknown>) {
      updates.push(patch);
    },
  };
}
test("disabled notifications do not deliver", async () => {
  const db = store([{ ...job }], false);
  let sent = 0;
  await dispatchReminders(
    db,
    async () => {
      sent++;
      return "id";
    },
    new Date("2026-12-29T12:00Z"),
  );
  assert.equal(sent, 0);
  assert.equal(db.updates[0].status, "cancelled");
});
test("revoked sharing cancels a queued social delivery", async () => {
  const db = {
    ...store([{ ...job }]),
    async allowed() {
      return false;
    },
  };
  let sent = 0;
  await dispatchReminders(
    db,
    async () => {
      sent++;
      return "receipt";
    },
    new Date("2026-12-29T12:00Z"),
  );
  assert.equal(sent, 0);
  assert.equal(db.updates[0].status, "cancelled");
});
test("dispatch defers during quiet hours and does not consume a delivery attempt", async () => {
  const db = store([{ ...job }]);
  let sent = 0;
  await dispatchReminders(
    db,
    async () => {
      sent++;
      return "id";
    },
    new Date("2026-12-29T23:00Z"),
  );
  assert.equal(sent, 0);
  assert.equal(db.updates[0].scheduled_for, "2026-12-30T08:00:00.000Z");
  assert.equal(db.updates[0].attempts, 0);
});
test("claimed jobs are delivered once and recorded with receipt", async () => {
  const db = store([{ ...job }]);
  let sent = 0;
  await dispatchReminders(
    db,
    async () => {
      sent++;
      return "receipt";
    },
    new Date("2026-12-29T12:00Z"),
  );
  await dispatchReminders(
    db,
    async () => {
      sent++;
      return "receipt";
    },
    new Date("2026-12-29T12:00Z"),
  );
  assert.equal(sent, 1);
  assert.equal(db.updates[0].delivery_id, "receipt");
});
test("known transient failures back off, uncertain push deliveries require review", async () => {
  let db = store([{ ...job }]);
  await dispatchReminders(
    db,
    async () => {
      throw new DeliveryFailure("429", true);
    },
    new Date("2026-12-29T12:00Z"),
  );
  assert.equal(db.updates[0].status, "failed");
  assert.equal(db.updates[0].scheduled_for, "2026-12-29T12:02:00.000Z");
  db = store([{ ...job, channel: "push" }]);
  await dispatchReminders(
    db,
    async () => {
      throw new DeliveryFailure("No acknowledgement", false, true);
    },
    new Date("2026-12-29T12:00Z"),
  );
  assert.equal(db.updates[0].status, "sending");
});
