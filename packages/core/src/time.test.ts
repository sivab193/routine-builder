import { test } from "node:test";
import assert from "node:assert/strict";
import { zonedDateTime, localWall, quietHours } from "./time";
test("timezone wall clock conversions work without relying on device timezone", () => {
  assert.equal(
    zonedDateTime("2026-12-29T09:00", "Asia/Kolkata").toISOString(),
    "2026-12-29T03:30:00.000Z",
  );
  assert.equal(
    zonedDateTime("2026-07-01T09:00", "America/New_York").toISOString(),
    "2026-07-01T13:00:00.000Z",
  );
});
test("DST gaps are rejected, folds resolve to a valid wall clock", () => {
  assert.throws(() => zonedDateTime("2026-03-08T02:30", "America/New_York"));
  assert.equal(
    localWall(
      zonedDateTime("2026-11-01T01:30", "America/New_York"),
      "America/New_York",
    ),
    "2026-11-01T01:30",
  );
});
test("quiet hours span midnight and honor timezone", () => {
  assert.ok(
    quietHours(new Date("2026-12-29T18:00Z"), "Asia/Kolkata", "22:00", "08:00"),
  );
  assert.ok(
    !quietHours(
      new Date("2026-12-29T12:00Z"),
      "Asia/Kolkata",
      "22:00",
      "08:00",
    ),
  );
});
