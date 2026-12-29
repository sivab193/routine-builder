"use client";
import {
  uid,
  shiftDate,
  planGroceries,
  logPlannedMeal,
  type State,
} from "@routine/core";
import {
  EntryForm,
  Input,
  Choice,
  PhotoInput,
  value,
  number,
  type Update,
} from "./components";
export default function MealPlanner({
  state,
  update,
  today,
}: {
  state: State;
  update: Update;
  today: string;
}) {
  return (
    <div className="module-extension">
      <div className="section-title spaced">
        <h2>Your recipes & meal plan</h2>
      </div>
      <EntryForm
        title="Add your own recipe"
        onSave={(f) => {
          const ingredients = value(f, "ingredients")
            .split("\n")
            .filter(Boolean)
            .map((line) => {
              const [name, qty, unit = "each"] = line
                .split("|")
                .map((s) => s.trim());
              const quantity = Number(qty);
              if (!name || !Number.isFinite(quantity) || quantity < 0)
                throw Error("Ingredients use name | quantity | unit.");
              return { name, quantity, unit };
            });
          update((s) => ({
            ...s,
            planning: {
              ...s.planning,
              recipes: [
                ...s.planning.recipes,
                {
                  id: uid(),
                  name: value(f, "name"),
                  servings: number(f, "servings"),
                  kcal: number(f, "kcal"),
                  protein: number(f, "protein"),
                  carbs: number(f, "carbs"),
                  fat: number(f, "fat"),
                  ingredients,
                  instructions: value(f, "instructions"),
                  source: "user",
                  licence: "user-owned",
                },
              ],
            },
          }));
        }}
      >
        <Input label="Recipe name" name="name" />
        <Input
          label="Recipe yield (servings)"
          name="servings"
          type="number"
          min={0.1}
          value={1}
        />
        <Input
          label="Total recipe calories"
          name="kcal"
          type="number"
          value={0}
        />
        <Input
          label="Total recipe protein (g)"
          name="protein"
          type="number"
          value={0}
        />
        <Input
          label="Total recipe carbs (g)"
          name="carbs"
          type="number"
          value={0}
        />
        <Input
          label="Total recipe fat (g)"
          name="fat"
          type="number"
          value={0}
        />
        <label className="field full">
          Ingredients · one per line
          <textarea
            aria-label="Recipe ingredients"
            name="ingredients"
            rows={4}
            placeholder={"Rice | 200 | g\nLentils | 100 | g"}
            required
          />
        </label>
        <label className="field full">
          Preparation notes
          <textarea name="instructions" rows={3} />
        </label>
      </EntryForm>
      {state.planning.recipes.length > 0 && (
        <EntryForm
          title="Plan a meal"
          onSave={(f) => {
            const recipe = state.planning.recipes.find(
              (r) => r.name === value(f, "recipe"),
            )!;
            update((s) => ({
              ...s,
              planning: {
                ...s.planning,
                mealPlan: [
                  ...s.planning.mealPlan,
                  {
                    id: uid(),
                    date: value(f, "date"),
                    mealType: value(f, "mealType"),
                    recipeId: recipe.id,
                    servings: number(f, "servings"),
                    logged: false,
                  },
                ],
              },
            }));
          }}
        >
          <Choice
            label="Choose recipe"
            name="recipe"
            values={state.planning.recipes.map((r) => r.name)}
          />
          <Input label="Planned date" name="date" type="date" value={today} />
          <Choice
            label="Planned meal"
            name="mealType"
            values={["Breakfast", "Lunch", "Dinner", "Snack"]}
          />
          <Input
            label="Servings to eat"
            name="servings"
            type="number"
            min={0.1}
            value={1}
          />
        </EntryForm>
      )}
      <div className="week-meals">
        {Array.from({ length: 7 }, (_, i) => shiftDate(today, i)).map(
          (date) => (
            <section className="card padded" key={date}>
              <h3>
                {new Date(date + "T12:00Z").toLocaleDateString("en", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </h3>
              {state.planning.mealPlan
                .filter((p) => p.date === date)
                .map((p) => (
                  <div className="planned-meal" key={p.id}>
                    <strong>
                      {
                        state.planning.recipes.find((r) => r.id === p.recipeId)
                          ?.name
                      }
                    </strong>
                    <small>
                      {p.mealType} · {p.servings} servings
                    </small>
                    <button
                      className="text-button"
                      disabled={p.logged}
                      onClick={() => update((s) => logPlannedMeal(s, p.id))}
                    >
                      {p.logged ? "Logged ✓" : "Log this meal"}
                    </button>
                    <button
                      className="text-button"
                      onClick={() =>
                        update((s) => ({
                          ...s,
                          planning: {
                            ...s.planning,
                            mealPlan: s.planning.mealPlan.filter(
                              (x) => x.id !== p.id,
                            ),
                          },
                        }))
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
            </section>
          ),
        )}
      </div>
      {!!state.lists.length && (
        <EntryForm
          title="Turn this week’s plan into groceries"
          button="Add missing ingredients"
          onSave={(f) => {
            const list = state.lists.find((l) => l.name === value(f, "list"))!;
            update((s) =>
              planGroceries(s, today, shiftDate(today, 6), list.id),
            );
          }}
        >
          <Choice
            label="Destination grocery list"
            name="list"
            values={state.lists.map((l) => l.name)}
          />
        </EntryForm>
      )}
      {state.meals
        .filter((m) => m.date === today)
        .map((m) => (
          <div key={m.id} className="meal-photo-row">
            <strong>{m.name}</strong>
            {m.photo && <img src={m.photo} alt={m.name} width="80" />}
            <PhotoInput
              label={`Photo for ${m.name}`}
              onPhoto={(photo) =>
                update((s) => ({
                  ...s,
                  meals: s.meals.map((x) =>
                    x.id === m.id ? { ...x, photo } : x,
                  ),
                }))
              }
            />
          </div>
        ))}
    </div>
  );
}
