import { z } from "zod";
import type { State, Workout, WorkoutExercise, Day, Block } from "./index";
import { dayComplete, shiftDate, uid } from "./index";
import { localWall } from "./time";
const id = z.string().min(1),
  text = z.string().min(1).max(2000),
  date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount = z.number().finite().nonnegative(),
  currency = z.enum(["USD", "INR"]);
export const planningSchema = z
  .object({
    templates: z
      .array(
        z.object({
          id,
          name: text,
          exercises: z.array(
            z.object({
              id,
              name: text,
              muscle: z.string(),
              sets: z.number().int().min(1).max(20),
              reps: z.number().int().min(1),
              weight: amount,
              restSeconds: z.number().int().min(10).max(1800),
            }),
          ),
        }),
      )
      .default([]),
    bodyweights: z
      .array(z.object({ id, date, kg: z.number().finite().positive() }))
      .default([]),
    recipes: z
      .array(
        z.object({
          id,
          name: text,
          servings: z.number().positive(),
          kcal: amount,
          protein: amount,
          carbs: amount,
          fat: amount,
          ingredients: z.array(
            z.object({ name: text, quantity: amount, unit: text }),
          ),
          instructions: z.string(),
          source: z.string().default("user"),
          licence: z.string().default("user-owned"),
        }),
      )
      .default([]),
    mealPlan: z
      .array(
        z.object({
          id,
          date,
          mealType: text,
          recipeId: id,
          servings: z.number().positive(),
          logged: z.boolean().default(false),
        }),
      )
      .default([]),
    pantry: z
      .array(
        z.object({
          id,
          name: text,
          quantity: amount,
          unit: text,
          category: text,
          cadenceDays: z.number().int().min(1),
          lastBought: date,
          low: z.boolean(),
        }),
      )
      .default([]),
    wears: z.array(z.object({ id, date, garmentId: id })).default([]),
    recurring: z
      .array(
        z.object({
          id,
          name: text,
          amount,
          currency,
          kind: z.enum(["income", "expense", "saving"]),
          category: text,
          nextDate: date,
          cadence: z.enum(["weekly", "biweekly", "monthly", "yearly"]),
          paidDates: z.array(date),
        }),
      )
      .default([]),
    budgets: z
      .array(
        z.object({ id, category: text, currency, cap: z.number().positive() }),
      )
      .default([]),
    fuel: z
      .array(
        z.object({
          id,
          vehicleId: id,
          date,
          odometer: amount,
          litres: z.number().positive(),
          cost: amount,
          currency,
          fullTank: z.boolean(),
        }),
      )
      .default([]),
    maintenance: z
      .array(
        z.object({
          id,
          vehicleId: id,
          title: text,
          dueDate: date.optional(),
          dueKm: amount.optional(),
          done: z.boolean(),
        }),
      )
      .default([]),
    itinerary: z
      .array(
        z.object({
          id,
          tripId: id,
          title: text,
          kind: z.enum(["flight", "train", "hotel", "activity"]),
          at: z.string().datetime(),
          timezone: text,
          notes: z.string(),
        }),
      )
      .default([]),
    notificationPrefs: z
      .object({
        routine: z.boolean(),
        events: z.boolean(),
        streak: z.boolean(),
        circle: z.boolean(),
        groceries: z.boolean(),
        channels: z.array(z.enum(["local", "email", "push"])),
      })
      .default({
        routine: false,
        events: false,
        streak: false,
        circle: false,
        groceries: false,
        channels: ["local"],
      }),
    remindersSeen: z.array(z.string()).default([]),
    streakMode: z.enum(["daily", "weekly"]).default("daily"),
    weeklyGoal: z.number().int().min(1).max(7).default(5),
    restSeconds: z.number().int().min(10).max(1800).default(90),
    followDeviceTimezone: z.boolean().default(true),
  })
  .prefault({});
export type Planning = z.infer<typeof planningSchema>;
export function emptyPlanning(): Planning {
  return planningSchema.parse(undefined);
}
export const starterTemplates: Planning["templates"] = [
  {
    id: "starter-push",
    name: "Push Day",
    exercises: [
      ["Barbell Bench Press - Medium Grip", "chest"],
      ["Dumbbell Shoulder Press", "shoulders"],
      ["Triceps Pushdown", "triceps"],
    ].map(([name, muscle], i) => ({
      id: "push-" + i,
      name,
      muscle,
      sets: 3,
      reps: 8,
      weight: 0,
      restSeconds: 90,
    })),
  },
  {
    id: "starter-pull",
    name: "Pull Day",
    exercises: [
      ["Pullups", "lats"],
      ["Seated Cable Rows", "middle back"],
      ["Dumbbell Bicep Curl", "biceps"],
    ].map(([name, muscle], i) => ({
      id: "pull-" + i,
      name,
      muscle,
      sets: 3,
      reps: 10,
      weight: 0,
      restSeconds: 90,
    })),
  },
  {
    id: "starter-legs",
    name: "Leg Day",
    exercises: [
      ["Barbell Squat", "quadriceps"],
      ["Romanian Deadlift", "hamstrings"],
      ["Standing Calf Raises", "calves"],
    ].map(([name, muscle], i) => ({
      id: "legs-" + i,
      name,
      muscle,
      sets: 3,
      reps: 8,
      weight: 0,
      restSeconds: 120,
    })),
  },
];
export function templateFromWorkout(
  workout: Workout,
  name = workout.name,
): Planning["templates"][number] {
  return {
    id: uid(),
    name,
    exercises: workout.exercises.map((e) => ({
      id: uid(),
      name: e.name,
      muscle: e.muscle,
      sets: Math.max(1, e.sets.filter((s) => !s.warmup).length),
      reps: e.sets.find((s) => !s.warmup)?.reps || 8,
      weight: e.sets.find((s) => !s.warmup)?.weight ?? 0,
      restSeconds: 90,
    })),
  };
}
export function workoutFromTemplate(
  template: Planning["templates"][number],
  date: string,
  history: Workout[],
  now = new Date(),
): Workout {
  return {
    id: uid(),
    name: template.name,
    date,
    startedAt: now.toISOString(),
    templateId: template.id,
    exercises: template.exercises.map((e) => {
      const previous = [...history]
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .flatMap((w) => w.exercises)
        .find((x) => x.name === e.name);
      return {
        id: uid(),
        name: e.name,
        muscle: e.muscle,
        restSeconds: e.restSeconds,
        sets: Array.from({ length: e.sets }, (_, i) => ({
          id: uid(),
          weight:
            previous?.sets.filter((s) => !s.warmup)[i]?.weight ?? e.weight,
          reps: previous?.sets.filter((s) => !s.warmup)[i]?.reps ?? e.reps,
          done: false,
          warmup: false,
        })),
      };
    }),
  };
}
export function progression(
  exercise: WorkoutExercise,
  history: Workout[],
  step = 2.5,
) {
  const previous = history
    .flatMap((w) => w.exercises)
    .find((e) => e.name === exercise.name);
  if (!previous) return null;
  const sets = previous.sets.filter((s) => s.done && !s.warmup);
  return sets.length && sets.every((s) => s.reps >= 10)
    ? Math.max(...sets.map((s) => s.weight)) + step
    : null;
}
export function prBoard(workouts: Workout[]) {
  const map = new Map<
    string,
    {
      name: string;
      weight: number;
      reps: number;
      oneRM: number;
      volume: number;
      history: { date: string; value: number }[];
    }
  >();
  for (const w of [...workouts].sort((a, b) => a.date.localeCompare(b.date)))
    for (const e of w.exercises) {
      const sets = e.sets.filter((s) => s.done && !s.warmup);
      if (!sets.length) continue;
      const best = sets.reduce((a, b) =>
          a.weight * (1 + a.reps / 30) > b.weight * (1 + b.reps / 30) ? a : b,
        ),
        entry = map.get(e.name) ?? {
          name: e.name,
          weight: 0,
          reps: 0,
          oneRM: 0,
          volume: 0,
          history: [],
        };
      const rm = best.weight * (1 + best.reps / 30);
      if (rm > entry.oneRM) {
        entry.weight = best.weight;
        entry.reps = best.reps;
        entry.oneRM = rm;
      }
      entry.volume += sets.reduce((s, x) => s + x.weight * x.reps, 0);
      entry.history.push({ date: w.date, value: rm });
      map.set(e.name, entry);
    }
  return [...map.values()].sort((a, b) => b.oneRM - a.oneRM);
}
export function weeklyVolume(workouts: Workout[], today: string) {
  const totals: Record<string, number> = {};
  for (const w of workouts.filter(
    (w) => w.date >= shiftDate(today, -6) && w.date <= today,
  ))
    for (const e of w.exercises)
      totals[e.muscle] =
        (totals[e.muscle] ?? 0) +
        e.sets
          .filter((s) => s.done && !s.warmup)
          .reduce((n, s) => n + s.weight * s.reps, 0);
  return totals;
}
export function logWear(
  state: State,
  date: string,
  ids = state.outfits[date] ?? [],
): State {
  const next = JSON.parse(JSON.stringify(state)) as State;
  for (const garmentId of new Set(ids)) {
    const garment = next.wardrobe.find((g) => g.id === garmentId);
    if (
      !garment ||
      garment.laundry ||
      next.planning.wears.some(
        (w) => w.date === date && w.garmentId === garmentId,
      )
    )
      continue;
    next.planning.wears.push({
      id: `wear:${date}:${garmentId}`,
      date,
      garmentId,
    });
    garment.wears++;
    garment.lastWorn = date;
    const sinceClean = next.planning.wears.filter(
      (w) =>
        w.garmentId === garmentId &&
        (!garment.cleanedAt || w.date > garment.cleanedAt),
    ).length;
    if (sinceClean >= (garment.laundryAfter ?? 3)) garment.laundry = true;
  }
  return next;
}
export function restock(state: State, today: string, listId: string): State {
  const next = JSON.parse(JSON.stringify(state)) as State,
    list = next.lists.find((l) => l.id === listId);
  if (!list) throw Error("Choose a grocery list.");
  for (const item of next.planning.pantry) {
    if (
      (item.low || shiftDate(item.lastBought, item.cadenceDays) <= today) &&
      !list.items.some(
        (i) => !i.checked && i.name.toLowerCase() === item.name.toLowerCase(),
      )
    )
      list.items.push({
        id: uid(),
        name: item.name,
        quantity: `${item.quantity} ${item.unit}`,
        category: item.category,
        checked: false,
      });
  }
  return next;
}
function normalized(quantity: number, unit: string) {
  const u = unit.toLowerCase().trim();
  return u === "kg"
    ? { quantity: quantity * 1000, unit: "g" }
    : u === "l"
      ? { quantity: quantity * 1000, unit: "ml" }
      : { quantity, unit: u };
}
export function planGroceries(
  state: State,
  from: string,
  to: string,
  listId: string,
): State {
  const next = JSON.parse(JSON.stringify(state)) as State,
    list = next.lists.find((l) => l.id === listId);
  if (!list) throw Error("Choose a grocery list.");
  const items = new Map<
    string,
    { name: string; quantity: number; unit: string }
  >();
  for (const plan of next.planning.mealPlan.filter(
    (p) => p.date >= from && p.date <= to,
  )) {
    const recipe = next.planning.recipes.find((r) => r.id === plan.recipeId);
    if (!recipe) continue;
    for (const ingredient of recipe.ingredients) {
      const item = normalized(
          (ingredient.quantity * plan.servings) / recipe.servings,
          ingredient.unit,
        ),
        key = ingredient.name.trim().toLowerCase() + "|" + item.unit;
      items.set(key, {
        name: ingredient.name,
        unit: item.unit,
        quantity: (items.get(key)?.quantity ?? 0) + item.quantity,
      });
    }
  }
  for (const [key, item] of items) {
    const onHand = next.planning.pantry
        .filter(
          (p) =>
            p.name.trim().toLowerCase() === item.name.trim().toLowerCase() &&
            !p.low,
        )
        .reduce((sum, p) => {
          const n = normalized(p.quantity, p.unit);
          return sum + (n.unit === item.unit ? n.quantity : 0);
        }, 0),
      needed = Math.max(0, item.quantity - onHand),
      itemId = `plan:${from}:${to}:${key}`;
    const previous = list.items.find((i) => i.id === itemId),
      quantity = `${Math.round(needed * 100) / 100} ${item.unit}`;
    list.items = list.items.filter((i) => i.id !== itemId);
    if (needed)
      list.items.push({
        id: itemId,
        name: item.name,
        quantity,
        checked: previous?.quantity === quantity ? previous.checked : false,
        category: "Meal plan",
      });
  }
  return next;
}
export function logPlannedMeal(state: State, planId: string): State {
  const next = JSON.parse(JSON.stringify(state)) as State,
    plan = next.planning.mealPlan.find((p) => p.id === planId);
  if (!plan || plan.logged) return state;
  const recipe = next.planning.recipes.find((r) => r.id === plan.recipeId);
  if (!recipe) throw Error("Recipe unavailable.");
  const scale = plan.servings / recipe.servings;
  next.meals.push({
    id: "meal-plan:" + plan.id,
    date: plan.date,
    name: recipe.name,
    type: plan.mealType,
    kcal: recipe.kcal * scale,
    protein: recipe.protein * scale,
    carbs: recipe.carbs * scale,
    fat: recipe.fat * scale,
  });
  plan.logged = true;
  return next;
}
export function nextDue(
  date: string,
  cadence: Planning["recurring"][number]["cadence"],
  anchorDay = Number(date.slice(8)),
) {
  if (cadence === "weekly" || cadence === "biweekly")
    return shiftDate(date, cadence === "weekly" ? 7 : 14);
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (cadence === "yearly" ? 12 : 1));
  d.setUTCDate(
    Math.min(
      anchorDay,
      new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    ),
  );
  return d.toISOString().slice(0, 10);
}
export function payRecurring(state: State, id: string): State {
  const next = JSON.parse(JSON.stringify(state)) as State,
    item = next.planning.recurring.find((r) => r.id === id);
  if (!item) return state;
  const transactionId = `recurring:${id}:${item.nextDate}`;
  if (!next.transactions.some((t) => t.id === transactionId))
    next.transactions.push({
      id: transactionId,
      date: item.nextDate,
      name: item.name,
      amount: item.amount,
      currency: item.currency,
      kind: item.kind,
      category: item.category,
    });
  item.paidDates.push(item.nextDate);
  item.nextDate = nextDue(
    item.nextDate,
    item.cadence,
    Number(item.paidDates[0].slice(8)),
  );
  return next;
}
export function budgetStatus(state: State, month: string) {
  return state.planning.budgets.map((b) => {
    const spent = state.transactions
      .filter(
        (t) =>
          t.kind === "expense" &&
          t.currency === b.currency &&
          t.category === b.category &&
          t.date.startsWith(month),
      )
      .reduce((s, t) => s + t.amount, 0);
    return {
      ...b,
      spent,
      remaining: b.cap - spent,
      percent: Math.round((spent / b.cap) * 100),
    };
  });
}
export function fuelEfficiency(logs: Planning["fuel"], vehicleId: string) {
  const full = logs
      .filter((l) => l.vehicleId === vehicleId)
      .sort((a, b) => a.odometer - b.odometer),
    end = full.at(-1);
  if (!end?.fullTank) return null;
  let index = full.length - 2;
  while (index >= 0 && !full[index].fullTank) index--;
  if (index < 0) return null;
  const distance = end.odometer - full[index].odometer,
    litres = full.slice(index + 1).reduce((s, l) => s + l.litres, 0);
  return distance > 0 && litres > 0
    ? {
        kmPerLitre: distance / litres,
        litresPer100km: (100 * litres) / distance,
      }
    : null;
}
export function weekStart(date: string) {
  const d = new Date(date + "T12:00:00Z");
  return shiftDate(date, -((d.getUTCDay() + 6) % 7));
}
export function weekProgress(
  days: Record<string, Day>,
  today: string,
  goal = 5,
) {
  const start = weekStart(today),
    completed = Object.values(days).filter(
      (d) => d.date >= start && d.date <= today && !d.rest && dayComplete(d),
    ).length;
  return {
    start,
    completed,
    goal,
    percent: Math.min(100, Math.round((completed / goal) * 100)),
  };
}
export function weeklyStreak(
  days: Record<string, Day>,
  today: string,
  goal = 5,
) {
  let start = weekStart(today),
    count = 0;
  for (let i = 0; i < 5200; i++) {
    const end = shiftDate(start, 6),
      done = Object.values(days).filter(
        (d) => d.date >= start && d.date <= end && !d.rest && dayComplete(d),
      ).length;
    if (done >= goal) count++;
    else if (i > 0) break;
    start = shiftDate(start, -7);
    if (!Object.keys(days).some((d) => d >= start && d <= shiftDate(start, 6)))
      break;
  }
  return count;
}
export function personalStats(state: State, today: string) {
  const completed = Object.values(state.days).filter(
      (d) => !d.rest && dayComplete(d),
    ).length,
    optional = Object.values(state.days).flatMap((d) =>
      d.blocks.filter((b) => !b.required && b.status === "done"),
    ).length,
    xp = completed * 100 + optional * 20 + state.workouts.length * 30;
  return {
    xp,
    level: 1 + Math.floor(xp / 1000),
    badges: [7, 30, 100, 365].filter(
      (n) => state.milestones.includes(n) || completed >= n,
    ),
    week: weekProgress(state.days, today, state.planning.weeklyGoal),
    proteinDays: Array.from({ length: 7 }, (_, i) =>
      shiftDate(today, -i),
    ).filter(
      (date) =>
        state.meals
          .filter((m) => m.date === date)
          .reduce((s, m) => s + m.protein, 0) >= state.profile.protein,
    ).length,
  };
}
export function generatedTasks(state: State, date: string): Block[] {
  const tasks: Block[] = [];
  for (const item of state.planning.recurring.filter((r) => r.nextDate <= date))
    tasks.push({
      id: "due:" + item.id,
      title: (item.kind === "income" ? "Record " : "Pay ") + item.name,
      module: "finance",
      time: "09:00",
      required: false,
      days: [0, 1, 2, 3, 4, 5, 6],
    });
  for (const item of state.planning.itinerary)
    if (localWall(new Date(item.at), item.timezone).slice(0, 10) === date)
      tasks.push({
        id: "itinerary:" + item.id,
        title: item.title,
        module: "travel",
        time: localWall(new Date(item.at), item.timezone).slice(11),
        required: false,
        days: [0, 1, 2, 3, 4, 5, 6],
      });
  return tasks;
}
