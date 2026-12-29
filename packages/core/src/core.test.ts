import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayKey,
  generateDay,
  dayComplete,
  streak,
  initialState,
  canAccess,
  plates,
  repairDay,
  nextOccurrence,
  currencyTotals,
  settleMissedDays,
  type Grant,
} from "./index";
test("local 4am boundary across DST", () => {
  assert.equal(
    dayKey(new Date("2026-03-08T07:30Z"), "America/New_York"),
    "2026-03-07",
  );
  assert.equal(
    dayKey(new Date("2026-03-08T08:01Z"), "America/New_York"),
    "2026-03-08",
  );
  assert.equal(
    dayKey(new Date("2026-11-01T08:30Z"), "America/New_York"),
    "2026-10-31",
  );
});
test("day snapshots do not change with routine edits", () => {
  const s = initialState();
  const day = generateDay("2026-12-28", s.blocks);
  s.blocks[0].title = "Changed";
  assert.notEqual(day.blocks[0].title, "Changed");
});
test("optional blocks never gate completion; skipped required blocks do", () => {
  const day = generateDay("2026-12-28", initialState().blocks);
  day.blocks.forEach((b) => (b.status = b.required ? "done" : "pending"));
  assert.ok(dayComplete(day));
  day.blocks[0].status = "skipped";
  assert.ok(!dayComplete(day));
});
test("rest days preserve but do not inflate streak", () => {
  const s = initialState();
  for (const date of ["2026-12-26", "2026-12-27", "2026-12-28"]) {
    s.days[date] = generateDay(date, s.blocks, s.restDays);
    s.days[date].blocks.forEach((b) => (b.status = "done"));
  }
  assert.equal(streak(s.days, "2026-12-28"), 2);
});
test("every module defaults private and grants respect detail, circle, revocation and level", () => {
  for (const module of initialState().profile.enabled) {
    const g: Grant = {
      id: "g",
      owner: "a",
      circle: "c",
      module,
      level: "view",
      detail: "summary",
    };
    assert.ok(!canAccess([], "a", "c", module));
    assert.ok(canAccess([g], "a", "c", module));
    assert.ok(!canAccess([g], "a", "other", module));
    assert.ok(!canAccess([g], "a", "c", module, "edit"));
    assert.ok(!canAccess([g], "a", "c", module, "view", "full"));
    assert.ok(!canAccess([{ ...g, revoked: true }], "a", "c", module));
  }
});
test("freeze applies once and bank cannot go negative", () => {
  const s = initialState();
  s.freezeBank = 1;
  s.days["2026-12-28"] = generateDay("2026-12-28", s.blocks);
  const next = settleMissedDays(s, "2026-12-30");
  assert.equal(next.freezeBank, 0);
  assert.ok(next.days["2026-12-28"].frozen);
  assert.ok(!next.days["2026-12-29"].frozen);
  assert.equal(settleMissedDays(next, "2026-12-30").freezeBank, 0);
});
test("repair requires completed today and bonus; limited to calendar month", () => {
  const s = initialState();
  for (const date of ["2026-12-28", "2026-12-29"])
    s.days[date] = generateDay(date, s.blocks);
  assert.equal(repairDay(s, "2026-12-28", "2026-12-29"), s);
  s.days["2026-12-29"].blocks.forEach((b) => (b.status = "done"));
  const repaired = repairDay(s, "2026-12-28", "2026-12-29");
  assert.ok(repaired.days["2026-12-28"].repaired);
  assert.deepEqual(repaired.repairs, ["2026-12"]);
});
test("plate calculation reports unrepresentable remainder", () => {
  assert.deepEqual(plates(100).plates, [
    { weight: 25, count: 1 },
    { weight: 15, count: 1 },
  ]);
  assert.equal(plates(101).remainder, 1);
});
test("leap birthday clamps to February", () => {
  assert.equal(
    nextOccurrence(
      {
        id: "e",
        title: "Birthday",
        at: "2024-02-29T10:00Z",
        timezone: "UTC",
        category: "Birthday",
        recurrence: "yearly",
        visibility: "private",
        reminders: [],
      },
      new Date("2025-01-01"),
    ).toISOString(),
    "2025-02-28T10:00:00.000Z",
  );
});
test("currencies never combined", () => {
  assert.deepEqual(
    currencyTotals(
      [
        {
          id: "x",
          name: "Rent",
          date: "2026-12-01",
          amount: 1000,
          currency: "INR",
          kind: "expense",
          category: "Rent",
        },
      ],
      "2026-12",
    ).map((t) => t.expense),
    [0, 1000],
  );
});
