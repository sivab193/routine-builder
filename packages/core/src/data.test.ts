import { test } from "node:test";
import assert from "node:assert/strict";
import {
  foods,
  foodNutrition,
  searchFoods,
  trackerCSV,
  type Tracker,
} from "./index";
test("USDA snapshot has licensed, complete per-100g values", () => {
  assert.equal(foods.length, 8157);
  for (const f of foods) {
    assert.equal(f.licence, "CC0-1.0");
    assert.equal(f.perGrams, 100);
    assert.ok(
      [f.kcal, f.protein, f.carbs, f.fat].every(
        (n) => Number.isFinite(n) && n >= 0,
      ),
    );
  }
});
test("food search and portion scaling preserve source values", () => {
  const f = searchFoods("hummus")[0];
  assert.ok(f);
  assert.equal(foodNutrition(f, 200).protein, Math.round(f.protein * 20) / 10);
  assert.throws(() => foodNutrition(f, -1));
});
test("tracker CSV escapes quotes and spreadsheet formula entry", () => {
  const t: Tracker = {
    id: "t",
    name: "Notes",
    goal: 0,
    icon: "note",
    fields: [{ id: "note", name: "Note", type: "text", unit: "" }],
    entries: [
      { id: "e", date: "2026-12-29", values: { note: '=IMPORTXML("url")' } },
    ],
  };
  const csv = trackerCSV(t);
  assert.ok(csv.includes("'=IMPORTXML"));
  assert.ok(csv.includes('""url""'));
});
