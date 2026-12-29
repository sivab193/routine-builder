import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  starterTemplates,
  workoutFromTemplate,
  templateFromWorkout,
  logWear,
  planGroceries,
  restock,
  logPlannedMeal,
  payRecurring,
  budgetStatus,
  fuelEfficiency,
  weekProgress,
  weeklyStreak,
  generateDay,
  shiftDate,
  planReminders,
  afterQuietHours,
  parseWorkspace,
} from "./index";
test("saved templates carry real prescriptions and prior session values", () => {
  const state = initialState(),
    w = workoutFromTemplate(starterTemplates[0], "2026-12-29", []);
  assert.equal(w.exercises.length, 3);
  w.exercises[0].sets[0].weight = 60;
  w.exercises[0].sets[0].reps = 10;
  w.exercises[0].sets[0].done = true;
  const t = templateFromWorkout(w, "My push"),
    next = workoutFromTemplate(t, "2026-12-30", [w]);
  assert.equal(next.exercises[0].sets[0].weight, 60);
  assert.equal(next.exercises[0].sets[0].reps, 10);
  assert.equal(next.exercises[0].sets[0].done, false);
  assert.equal(next.templateId, t.id);
});
test("dated wear logging is idempotent and sends worn items to laundry", () => {
  let s = initialState();
  s.wardrobe = [
    {
      id: "shirt",
      name: "Shirt",
      color: "#aaa",
      category: "Top",
      wears: 0,
      laundry: false,
      laundryAfter: 2,
    },
  ];
  s.outfits["2026-12-29"] = ["shirt"];
  s = logWear(s, "2026-12-29");
  s = logWear(s, "2026-12-29");
  assert.equal(s.wardrobe[0].wears, 1);
  s = logWear(s, "2026-12-30", ["shirt"]);
  assert.equal(s.wardrobe[0].wears, 2);
  assert.ok(s.wardrobe[0].laundry);
});
test("meal plan scales ingredients, converts units, subtracts pantry and avoids duplicates", () => {
  let s = initialState();
  s.planning.recipes = [
    {
      id: "recipe",
      name: "Lunch",
      servings: 2,
      kcal: 800,
      protein: 40,
      carbs: 100,
      fat: 20,
      ingredients: [{ name: "Rice", quantity: 0.2, unit: "kg" }],
      instructions: "Cook",
      source: "user",
      licence: "user-owned",
    },
  ];
  s.planning.mealPlan = [
    {
      id: "plan",
      recipeId: "recipe",
      date: "2026-12-29",
      mealType: "Lunch",
      servings: 4,
      logged: false,
    },
  ];
  s.planning.pantry = [
    {
      id: "rice",
      name: "rice",
      quantity: 100,
      unit: "g",
      category: "Pantry",
      cadenceDays: 7,
      lastBought: "2026-12-29",
      low: false,
    },
  ];
  s = planGroceries(s, "2026-12-29", "2026-12-30", "weekly");
  assert.equal(s.lists[0].items[0].quantity, "300 g");
  s = planGroceries(s, "2026-12-29", "2026-12-30", "weekly");
  assert.equal(s.lists[0].items.length, 1);
  s = logPlannedMeal(s, "plan");
  s = logPlannedMeal(s, "plan");
  assert.equal(s.meals.length, 1);
  assert.equal(s.meals[0].kcal, 1600);
});
test("staples are added only when due or explicitly low", () => {
  let s = initialState();
  s.planning.pantry = [
    {
      id: "milk",
      name: "Milk",
      quantity: 1,
      unit: "L",
      category: "Dairy",
      cadenceDays: 4,
      lastBought: "2026-12-28",
      low: false,
    },
  ];
  assert.equal(restock(s, "2026-12-29", "weekly").lists[0].items.length, 0);
  s = restock(s, "2027-01-01", "weekly");
  assert.equal(s.lists[0].items.length, 1);
  assert.equal(restock(s, "2027-01-01", "weekly").lists[0].items.length, 1);
});
test("recurring bills advance clamped month dates and budgets isolate currencies", () => {
  let s = initialState();
  s.planning.recurring = [
    {
      id: "rent",
      name: "Rent",
      amount: 1000,
      currency: "USD",
      kind: "expense",
      category: "Rent",
      nextDate: "2027-01-31",
      cadence: "monthly",
      paidDates: [],
    },
  ];
  s = payRecurring(s, "rent");
  assert.equal(s.planning.recurring[0].nextDate, "2027-02-28");
  s.planning.budgets = [
    { id: "usd", category: "Rent", currency: "USD", cap: 900 },
    { id: "inr", category: "Rent", currency: "INR", cap: 900 },
  ];
  assert.deepEqual(
    budgetStatus(s, "2027-01").map((b) => b.spent),
    [1000, 0],
  );
});
test("fuel efficiency includes intervening partial fills", () => {
  const base = { vehicleId: "car", cost: 0, currency: "USD" as const };
  const logs = [
    {
      ...base,
      id: "a",
      date: "2026-12-01",
      odometer: 100,
      litres: 20,
      fullTank: true,
    },
    {
      ...base,
      id: "b",
      date: "2026-12-02",
      odometer: 200,
      litres: 5,
      fullTank: false,
    },
    {
      ...base,
      id: "c",
      date: "2026-12-03",
      odometer: 400,
      litres: 15,
      fullTank: true,
    },
  ];
  assert.equal(fuelEfficiency(logs, "car")?.kmPerLitre, 15);
});
test("weekly goals tolerate missed days without inflating completions from rest", () => {
  const s = initialState();
  for (let i = 0; i < 14; i++) {
    const date = shiftDate("2026-12-14", i);
    s.days[date] = generateDay(date, s.blocks, []);
    if (i % 7 < 5) s.days[date].blocks.forEach((b) => (b.status = "done"));
  }
  assert.equal(weekProgress(s.days, "2026-12-27", 5).completed, 5);
  assert.equal(weeklyStreak(s.days, "2026-12-27", 5), 2);
});
test("reminders honor overnight quiet hours, dedupe and one channel", () => {
  const s = initialState();
  s.profile.timezone = "UTC";
  s.profile.quietStart = "22:00";
  s.profile.quietEnd = "08:00";
  s.blocks = [
    {
      id: "late",
      title: "Read",
      module: "custom",
      required: true,
      time: "23:00",
      days: [0, 1, 2, 3, 4, 5, 6],
    },
  ];
  s.planning.notificationPrefs = {
    routine: true,
    events: false,
    streak: false,
    circle: false,
    groceries: false,
    channels: ["email", "push"],
  };
  const reminders = planReminders(
    s,
    new Date("2026-12-29T12:00Z"),
    new Date("2026-12-30T12:00Z"),
  );
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].at, "2026-12-30T08:00:00.000Z");
  assert.equal(reminders[0].channel, "email");
  s.planning.remindersSeen = [reminders[0].id];
  assert.equal(
    planReminders(
      s,
      new Date("2026-12-29T12:00Z"),
      new Date("2026-12-30T12:00Z"),
    ).length,
    0,
  );
});
test("old backups receive planning defaults without changing existing logs", () => {
  const s = initialState();
  const { planning, ...legacy } = s;
  assert.deepEqual(parseWorkspace(legacy).planning, planning);
});
