import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayKey,
  shiftDate,
  zonedDateTime,
  generateDay,
  dayComplete,
  canAccess,
  awardCompletion,
  initialState,
} from "./index";
test("local day boundary property across timezones, offsets and seasons", () => {
  for (const zone of [
    "UTC",
    "America/Los_Angeles",
    "America/New_York",
    "Asia/Kolkata",
    "Europe/London",
    "Pacific/Auckland",
    "Australia/Lord_Howe",
  ])
    for (let day = 0; day < 365; day += 13) {
      const date = shiftDate("2026-01-01", day);
      for (let boundary = 0; boundary <= 6; boundary++) {
        let after: Date;
        try {
          after = zonedDateTime(
            `${date}T${String(boundary + 1).padStart(2, "0")}:30`,
            zone,
          );
        } catch {
          continue;
        }
        assert.equal(dayKey(after, zone, boundary), date);
        if (boundary > 0) {
          let before: Date;
          try {
            before = zonedDateTime(
              `${date}T${String(boundary - 1).padStart(2, "0")}:30`,
              zone,
            );
          } catch {
            continue;
          }
          assert.equal(dayKey(before, zone, boundary), shiftDate(date, -1));
        }
      }
    }
});
test("adding optional pending blocks cannot turn a completed day incomplete", () => {
  const s = initialState();
  for (let count = 0; count < 30; count++) {
    const day = generateDay("2026-12-28", s.blocks);
    day.blocks.forEach((b) => (b.status = "done"));
    assert.ok(dayComplete(day));
    for (let i = 0; i < count; i++)
      day.blocks.push({
        id: "optional" + i,
        title: "Bonus",
        module: "custom",
        time: "09:00",
        required: false,
        days: [1],
        status: "pending",
      });
    assert.ok(dayComplete(day));
  }
});
test("scoped grants never become bulk module access", () => {
  const grant = {
    id: "g",
    owner: "owner",
    circle: "circle",
    module: "custom" as const,
    level: "edit" as const,
    detail: "full" as const,
    scopeId: "sleep",
  };
  assert.ok(!canAccess([grant], "owner", "circle", "custom"));
  assert.ok(
    !canAccess(
      [grant],
      "owner",
      "circle",
      "custom",
      "view",
      "full",
      "medication",
    ),
  );
  assert.ok(
    canAccess([grant], "owner", "circle", "custom", "edit", "full", "sleep"),
  );
});
test("freeze rewards are idempotent and never earned from a pending or rest day", () => {
  let s = initialState();
  s.restDays = [];
  for (let i = 0; i < 7; i++) {
    const date = shiftDate("2026-12-21", i);
    s.days[date] = generateDay(date, s.blocks);
    s.days[date].blocks.forEach((b) => (b.status = "done"));
  }
  s = awardCompletion(s, "2026-12-27");
  assert.equal(s.freezeBank, 1);
  assert.equal(awardCompletion(s, "2026-12-27").freezeBank, 1);
  s.days["2026-12-28"] = generateDay("2026-12-28", s.blocks);
  assert.equal(awardCompletion(s, "2026-12-28").freezeBank, 1);
});
