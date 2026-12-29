import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  generateDay,
  editRoutine,
  editTrackerField,
  trackerEntryValues,
  moduleStreak,
  widgetSnapshot,
  readableWidget,
  type Tracker,
} from "./index";
test("native routine edits preserve historical snapshots", () => {
  let s = initialState();
  const day = generateDay("2026-12-29", s.blocks);
  s.days[day.date] = day;
  const b = s.blocks[0];
  s = editRoutine(s, b.id, { title: "Edited future routine" });
  assert.equal(s.blocks[0].title, "Edited future routine");
  assert.equal(
    s.days[day.date].blocks.find((x) => x.id === b.id)?.title,
    b.title,
  );
  assert.throws(() => editRoutine(s, b.id, { time: "25:00" }));
});
test("tracker schema edits retain IDs/history and reject destructive type changes", () => {
  const t: Tracker = {
    id: "t",
    name: "Sleep",
    icon: "moon",
    goal: 8,
    fields: [{ id: "hours", name: "Hours", type: "number", unit: "h" }],
    entries: [{ id: "e", date: "2026-12-29", values: { hours: "8" } }],
  };
  const edited = editTrackerField(t, "hours", { name: "Sleep hours" });
  assert.equal(edited.entries[0].values.hours, "8");
  assert.throws(() => editTrackerField(t, "hours", { type: "boolean" }));
  assert.throws(() => trackerEntryValues(t, { hours: "Infinity" }));
  assert.deepEqual(trackerEntryValues(t, { hours: " 7.5 " }), { hours: "7.5" });
});
test("widgets are opt-in, redact titles and expire stale completion", () => {
  const s = initialState();
  s.profile.timezone = "UTC";
  const now = new Date("2026-12-29T12:00Z");
  s.events = [
    {
      id: "private",
      title: "Sensitive appointment",
      at: "2027-01-01T12:00Z",
      timezone: "UTC",
      category: "Personal",
      recurrence: "none",
      visibility: "private",
      reminders: [],
    },
  ];
  const hidden = widgetSnapshot(
    s,
    { enabled: false, showTitles: true, eventId: "private" },
    now,
  );
  assert(!JSON.stringify(hidden).includes("Sensitive"));
  const shown = widgetSnapshot(
    s,
    { enabled: true, showTitles: false, eventId: "private" },
    now,
  );
  assert.equal(shown.eventTitle, "Your chosen moment");
  assert(readableWidget(shown, now));
  assert.equal(readableWidget(shown, new Date("2026-12-30T12:00Z")), null);
});
test("module and paired streaks use scheduled snapshots, ignore rest and do not reset pending today", () => {
  const s = initialState();
  for (const date of ["2026-12-27", "2026-12-28", "2026-12-29"]) {
    s.days[date] = {
      date,
      rest: date === "2026-12-27",
      blocks: [
        {
          id: "g",
          module: "gym",
          title: "Gym",
          time: "09:00",
          required: true,
          days: [1],
          status: date === "2026-12-29" ? "pending" : "done",
        },
        {
          id: "m",
          module: "meals",
          title: "Meals",
          time: "12:00",
          required: true,
          days: [1],
          status: "done",
        },
      ],
    };
  }
  assert.equal(moduleStreak(s, "2026-12-29", ["gym"]), 1);
  assert.equal(moduleStreak(s, "2026-12-29", ["gym", "meals"]), 1);
  assert.equal(moduleStreak(s, "2026-12-29", ["meals"]), 2);
});
