"use client";
import { useState } from "react";
import { searchFoods, foodNutrition, uid } from "@routine/core";
import type { Update } from "./components";
export default function FoodSearch({
  update,
  today,
}: {
  update: Update;
  today: string;
}) {
  const [query, setQuery] = useState(""),
    [grams, setGrams] = useState("100"),
    [meal, setMeal] = useState("Snack"),
    [status, setStatus] = useState("");
  const results = searchFoods(query);
  return (
    <section className="card padded">
      <h2>Find a food, even offline</h2>
      <p>
        USDA FoodData Central · Foundation Foods + SR Legacy · CC0. Values are
        per 100 g; check raw/cooked descriptions and choose your actual portion.
      </p>
      <div className="form-grid">
        <label className="field full">
          Search food database
          <input
            aria-label="Search food database"
            placeholder="Rice, lentils, chicken, yogurt…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="field">
          Food weight (g)
          <input
            aria-label="Food weight (g)"
            type="number"
            min=".1"
            step="any"
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
          />
        </label>
        <label className="field">
          Log as
          <select value={meal} onChange={(e) => setMeal(e.target.value)}>
            {["Breakfast", "Lunch", "Dinner", "Snack"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="food-results">
        {results.map((food) => (
          <div className="list-row" key={food.id}>
            <div className="grow">
              <strong>{food.name}</strong>
              <p>
                {food.kcal} kcal · {food.protein} g protein / 100 g
              </p>
              {!!food.portions.length && (
                <select
                  aria-label={`Portion for ${food.name}`}
                  defaultValue=""
                  onChange={(e) => e.target.value && setGrams(e.target.value)}
                >
                  <option value="">Use a USDA portion</option>
                  {food.portions.map((p, i) => (
                    <option key={i} value={p.grams}>
                      {p.label} · {p.grams} g
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button
              className="button secondary"
              onClick={() => {
                try {
                  const nutrition = foodNutrition(food, Number(grams));
                  update((s) => ({
                    ...s,
                    meals: [
                      ...s.meals,
                      {
                        id: uid(),
                        date: today,
                        name: `${food.name} (${grams} g)`,
                        type: meal,
                        ...nutrition,
                      },
                    ],
                  }));
                  setStatus(`Logged ${grams} g of ${food.name}.`);
                } catch (e) {
                  setStatus((e as Error).message);
                }
              }}
            >
              Log food
            </button>
          </div>
        ))}
      </div>
      {query && results.length === 0 && (
        <p>No matching food. Custom meal entry is always available.</p>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
