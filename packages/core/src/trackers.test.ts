import { test } from "node:test";
import assert from "node:assert/strict";
import {
  trackerProgress,
  trackerBlockComplete,
  parseWorkspace,
  initialState,
  convertWorkoutUnits,
  type Tracker,
} from "./index";
test("custom tracker numeric logs sum without AI", () => {
  const tracker: Tracker = {
    id: "sleep",
    name: "Sleep",
    icon: "activity",
    goal: 8,
    fields: [{ id: "hours", name: "Hours", type: "number", unit: "hrs" }],
    entries: [
      { id: "a", date: "2026-12-29", values: { hours: "7" } },
      { id: "b", date: "2026-12-29", values: { hours: "1" } },
    ],
  };
  assert.equal(trackerProgress(tracker, "2026-12-29"), 8);
  assert.ok(
    trackerBlockComplete(
      {
        id: "x",
        title: "Sleep",
        module: "custom",
        time: "09:00",
        required: true,
        days: [1],
        trackerId: "sleep",
        target: 8,
      },
      [tracker],
      "2026-12-29",
    ),
  );
});
test("custom yes/no trackers count affirmative entries only", () => {
  const tracker: Tracker = {
    id: "meds",
    name: "Medication",
    icon: "activity",
    goal: 1,
    fields: [{ id: "taken", name: "Taken", type: "boolean", unit: "" }],
    entries: [
      { id: "a", date: "2026-12-29", values: { taken: "No" } },
      { id: "b", date: "2026-12-29", values: { taken: "Yes" } },
    ],
  };
  assert.equal(trackerProgress(tracker, "2026-12-29"), 1);
});
test("backup validation rejects malformed or negative values and fills optional extensions", () => {
  const state = initialState();
  assert.ok(parseWorkspace(state));
  assert.throws(() => parseWorkspace({ ...state, freezeBank: -1 }));
  assert.throws(() =>
    parseWorkspace({
      ...state,
      profile: { ...state.profile, timezone: "Imaginary/Place" },
    }),
  );
  assert.throws(() =>
    parseWorkspace({
      ...state,
      meals: [
        {
          id: "x",
          date: "2026-12-29",
          name: "meal",
          type: "Lunch",
          kcal: -1,
          protein: 0,
          carbs: 0,
          fat: 0,
        },
      ],
    }),
  );
});
test("unit changes convert workout histories rather than re-labeling weights", () => {
  const state = initialState();
  state.workouts = [
    {
      id: "w",
      name: "Session",
      date: "2026-12-29",
      startedAt: "2026-12-29T10:00:00Z",
      exercises: [
        {
          id: "e",
          name: "Bench",
          muscle: "Chest",
          sets: [{ id: "s", weight: 60, reps: 8, done: true, warmup: false }],
        },
      ],
    },
  ];
  const lbs = convertWorkoutUnits(state, "lb");
  assert.ok(
    Math.abs(lbs.workouts[0].exercises[0].sets[0].weight - 132.277) < 0.001,
  );
  const kg = convertWorkoutUnits(lbs, "kg");
  assert.equal(kg.workouts[0].exercises[0].sets[0].weight, 60);
  assert.equal(state.profile.units, "kg");
});
