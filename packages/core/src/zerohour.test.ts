import { test } from "node:test";
import assert from "node:assert/strict";
import { importZeroHour } from "./zerohour";
test("ZeroHour import preserves absolute time and imports privately", () => {
  const events = importZeroHour([
    {
      id: "legacy",
      title: "Trip",
      date: "2027-01-01T09:00:00.000Z",
      timezone: "Asia/Kolkata",
      isPublic: true,
    },
  ]);
  assert.equal(events[0].at, "2027-01-01T09:00:00.000Z");
  assert.equal(events[0].visibility, "private");
  assert.equal(events[0].id, "zerohour-legacy");
});
test("ZeroHour local wall dates use explicit timezone and invalid rows fail atomically", () => {
  assert.equal(
    importZeroHour([
      { title: "Day", date: "2027-01-01T09:00", timezone: "Asia/Kolkata" },
    ])[0].at,
    "2027-01-01T03:30:00.000Z",
  );
  assert.throws(() => importZeroHour([{ title: "Broken", date: "invalid" }]));
});
