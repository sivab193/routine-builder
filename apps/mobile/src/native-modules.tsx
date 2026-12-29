import { useState } from "react";
import { View, Text, Image, TextInput, Pressable, Alert } from "react-native";
import * as Crypto from "expo-crypto";
import {
  shiftDate,
  logWear,
  zonedDateTime,
  nextOccurrence,
  currencyTotals,
  budgetStatus,
  payRecurring,
  restock,
  planGroceries,
  logPlannedMeal,
  fuelEfficiency,
  personalStats,
  prBoard,
  starterTemplates,
  workoutFromTemplate,
  templateFromWorkout,
  parseWorkspace,
  type State,
  type Module,
} from "@routine/core";
import { NativeForm, NativeButton, native, type Field } from "./forms";
import { backend } from "./cloud";
import PhotoButton from "./photo-button";
import ForegroundCheckin from "./location-checkin";
import { NativeSavings, NativeVehiclePlans } from "./extended-planners";
const id = () => Crypto.randomUUID();
type Update = (fn: (s: State) => State) => void;
export default function NativeModules({
  state,
  update,
  today,
}: {
  state: State;
  update: Update;
  today: string;
}) {
  const [screen, setScreen] = useState(""),
    [outfitDate, setOutfitDate] = useState(shiftDate(today, 1));
  const number = (v: Record<string, string>, k: string) => Number(v[k] || 0);
  const currencies = ["USD", "INR"];
  const stats = personalStats(state, today);
  return (
    <View>
      <Text style={native.heading}>Your whole everyday</Text>
      <View style={native.wrap}>
        {[
          "Routines",
          "Training plans",
          "Meals & pantry",
          "Wardrobe",
          "Events",
          "Finance",
          "Travel",
          "Circles",
          "Review",
          "Settings",
        ].map((s) => (
          <NativeButton
            key={s}
            text={(screen === s ? "✓ " : "") + s}
            onPress={() => setScreen(screen === s ? "" : s)}
          />
        ))}
      </View>
      {screen === "Routines" && (
        <>
          <NativeForm
            title="Add a repeating routine block"
            fields={[
              { key: "title", label: "Block title" },
              {
                key: "module",
                label: "Module",
                options: state.profile.enabled,
              },
              { key: "time", label: "Time", type: "time", value: "09:00" },
              {
                key: "days",
                label: "Days (0=Sun, 1=Mon…)",
                value: "0,1,2,3,4,5,6",
              },
              {
                key: "required",
                label: "Required for completion",
                options: ["Yes", "No"],
              },
            ]}
            onSave={(v) => {
              const days = v.days.split(",").map(Number);
              if (
                !days.length ||
                days.some((n) => !Number.isInteger(n) || n < 0 || n > 6) ||
                !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)
              )
                throw Error("Check weekdays and HH:MM time.");
              update((s) => ({
                ...s,
                blocks: [
                  ...s.blocks,
                  {
                    id: id(),
                    title: v.title,
                    module: v.module as Module,
                    time: v.time,
                    days,
                    required: v.required === "Yes",
                  },
                ],
              }));
            }}
          />
          {state.blocks.map((b) => (
            <View style={native.card} key={b.id}>
              <Text style={native.text}>
                {b.title} · {b.time}
              </Text>
              <Text style={native.muted}>
                {b.module} · days {b.days.join(",")} ·{" "}
                {b.required ? "Required" : "Optional"}
              </Text>
              <NativeButton
                text="Toggle required"
                onPress={() =>
                  update((s) => ({
                    ...s,
                    blocks: s.blocks.map((x) =>
                      x.id === b.id ? { ...x, required: !x.required } : x,
                    ),
                  }))
                }
              />
              <NativeButton
                text="Remove future block"
                onPress={() =>
                  update((s) => ({
                    ...s,
                    blocks: s.blocks.filter((x) => x.id !== b.id),
                  }))
                }
              />
            </View>
          ))}
          <View style={native.card}>
            <Text style={native.heading}>Rest days</Text>
            <View style={native.wrap}>
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
                <NativeButton
                  key={d}
                  text={(state.restDays.includes(i) ? "✓ " : "") + d}
                  onPress={() =>
                    update((s) => ({
                      ...s,
                      restDays: s.restDays.includes(i)
                        ? s.restDays.filter((d) => d !== i)
                        : [...s.restDays, i],
                    }))
                  }
                />
              ))}
            </View>
          </View>
        </>
      )}
      {screen === "Training plans" && (
        <>
          {[...starterTemplates, ...state.planning.templates].map((t) => (
            <View style={native.card} key={t.id}>
              <Text style={native.heading}>{t.name}</Text>
              <Text style={native.muted}>
                {t.exercises
                  .map((e) => e.name + " " + e.sets + "×" + e.reps)
                  .join("\n")}
              </Text>
              <NativeButton
                text={"Start " + t.name}
                onPress={() => {
                  if (state.activeWorkout)
                    return Alert.alert(
                      "Session in progress",
                      "Finish it before starting another.",
                    );
                  update((s) => ({
                    ...s,
                    activeWorkout: workoutFromTemplate(t, today, s.workouts),
                  }));
                  Alert.alert("Started", "Open Gym to log your sets.");
                }}
              />
            </View>
          ))}
          {state.workouts[0] && (
            <NativeButton
              text="Save latest workout as template"
              onPress={() =>
                update((s) => ({
                  ...s,
                  planning: {
                    ...s.planning,
                    templates: [
                      ...s.planning.templates,
                      templateFromWorkout(s.workouts[0]),
                    ],
                  },
                }))
              }
            />
          )}
          <NativeForm
            title="Bodyweight"
            fields={[
              { key: "kg", label: "Weight (kg)", type: "number" },
              { key: "date", label: "Weight date", type: "date", value: today },
            ]}
            onSave={(v) => {
              if (number(v, "kg") <= 0) throw Error("Enter a positive weight.");
              update((s) => ({
                ...s,
                planning: {
                  ...s.planning,
                  bodyweights: [
                    ...s.planning.bodyweights,
                    { id: id(), date: v.date, kg: number(v, "kg") },
                  ],
                },
              }));
            }}
          />
          {prBoard(state.workouts).map((p) => (
            <View style={native.row} key={p.name}>
              <Text style={native.text}>{p.name}</Text>
              <Text style={native.muted}>
                {p.oneRM.toFixed(1)} {state.profile.units} estimated 1RM ·{" "}
                {p.weight} × {p.reps}
              </Text>
            </View>
          ))}
        </>
      )}
      {screen === "Meals & pantry" && (
        <>
          <NativeForm
            title="Add recipe"
            fields={[
              { key: "name", label: "Recipe name" },
              {
                key: "servings",
                label: "Recipe yield",
                type: "number",
                value: "1",
              },
              {
                key: "kcal",
                label: "Total calories",
                type: "number",
                value: "0",
              },
              {
                key: "protein",
                label: "Total protein (g)",
                type: "number",
                value: "0",
              },
              {
                key: "ingredients",
                label:
                  "Ingredients (name | quantity | unit; separate with semicolons)",
              },
              { key: "notes", label: "Preparation notes", optional: true },
            ]}
            onSave={(v) => {
              if (number(v, "servings") <= 0)
                throw Error("Enter a positive yield.");
              const ingredients = v.ingredients.split(";").map((line) => {
                const [name, qty, unit = "each"] = line
                  .split("|")
                  .map((t) => t.trim());
                if (!name || !Number.isFinite(Number(qty)) || Number(qty) < 0)
                  throw Error("Use name | quantity | unit.");
                return { name, quantity: Number(qty), unit };
              });
              update((s) => ({
                ...s,
                planning: {
                  ...s.planning,
                  recipes: [
                    ...s.planning.recipes,
                    {
                      id: id(),
                      name: v.name,
                      servings: number(v, "servings"),
                      kcal: number(v, "kcal"),
                      protein: number(v, "protein"),
                      carbs: 0,
                      fat: 0,
                      ingredients,
                      instructions: v.notes,
                      source: "user",
                      licence: "user-owned",
                    },
                  ],
                },
              }));
            }}
          />
          {!!state.planning.recipes.length && (
            <NativeForm
              title="Plan a meal"
              fields={[
                {
                  key: "recipe",
                  label: "Recipe",
                  options: state.planning.recipes.map((r) => r.name),
                },
                { key: "date", label: "Meal date", type: "date", value: today },
                {
                  key: "meal",
                  label: "Meal type",
                  options: ["Breakfast", "Lunch", "Dinner", "Snack"],
                },
                {
                  key: "servings",
                  label: "Servings",
                  type: "number",
                  value: "1",
                },
              ]}
              onSave={(v) => {
                if (number(v, "servings") <= 0)
                  throw Error("Enter a positive serving count.");
                update((s) => ({
                  ...s,
                  planning: {
                    ...s.planning,
                    mealPlan: [
                      ...s.planning.mealPlan,
                      {
                        id: id(),
                        date: v.date,
                        mealType: v.meal,
                        recipeId: s.planning.recipes.find(
                          (r) => r.name === v.recipe,
                        )!.id,
                        servings: number(v, "servings"),
                        logged: false,
                      },
                    ],
                  },
                }));
              }}
            />
          )}
          {state.planning.mealPlan.map((p) => (
            <View style={native.card} key={p.id}>
              <Text style={native.text}>
                {state.planning.recipes.find((r) => r.id === p.recipeId)?.name}{" "}
                · {p.date}
              </Text>
              <NativeButton
                text={p.logged ? "Logged ✓" : "Log planned meal"}
                onPress={() => update((s) => logPlannedMeal(s, p.id))}
              />
            </View>
          ))}
          {!!state.lists.length && (
            <NativeButton
              text="Plan → missing groceries for this week"
              onPress={() =>
                update((s) =>
                  planGroceries(s, today, shiftDate(today, 6), s.lists[0].id),
                )
              }
            />
          )}
          <NativeForm
            title="Pantry staple"
            fields={[
              { key: "name", label: "Staple" },
              { key: "quantity", label: "On hand", type: "number", value: "1" },
              { key: "unit", label: "Unit", value: "each" },
              {
                key: "cadence",
                label: "Restock every days",
                type: "number",
                value: "7",
              },
            ]}
            onSave={(v) => {
              if (number(v, "cadence") < 1)
                throw Error("Cadence must be at least a day.");
              update((s) => ({
                ...s,
                planning: {
                  ...s.planning,
                  pantry: [
                    ...s.planning.pantry,
                    {
                      id: id(),
                      name: v.name,
                      quantity: number(v, "quantity"),
                      unit: v.unit,
                      cadenceDays: number(v, "cadence"),
                      lastBought: today,
                      category: "Pantry",
                      low: false,
                    },
                  ],
                },
              }));
            }}
          />
          {state.planning.pantry.map((p) => (
            <View style={native.row} key={p.id}>
              <Text style={native.text}>
                {p.name} · {p.quantity} {p.unit}
              </Text>
              <NativeButton
                text={p.low ? "Running low ✓" : "Flag running low"}
                onPress={() =>
                  update((s) => {
                    s.planning.pantry.find((x) => x.id === p.id)!.low = !p.low;
                    return s;
                  })
                }
              />
            </View>
          ))}
          {!!state.lists.length && (
            <NativeButton
              text="Add due staples to groceries"
              onPress={() => update((s) => restock(s, today, s.lists[0].id))}
            />
          )}
        </>
      )}
      {screen === "Wardrobe" && (
        <>
          <NativeForm
            title="Add wardrobe item"
            fields={[
              { key: "name", label: "Item name" },
              {
                key: "category",
                label: "Clothing category",
                options: ["Top", "Bottom", "Shoes", "Outerwear", "Accessory"],
              },
              { key: "color", label: "Color", value: "#bea1de" },
            ]}
            onSave={(v) =>
              update((s) => ({
                ...s,
                wardrobe: [
                  ...s.wardrobe,
                  {
                    id: id(),
                    name: v.name,
                    category: v.category,
                    color: v.color,
                    wears: 0,
                    laundry: false,
                  },
                ],
              }))
            }
          />
          <Text style={native.label}>Plan outfit date</Text>
          <TextInput
            accessibilityLabel="Plan outfit date"
            style={native.input}
            value={outfitDate}
            onChangeText={setOutfitDate}
          />
          {state.wardrobe.map((g) => (
            <View style={native.card} key={g.id}>
              {g.photo && (
                <Image
                  source={{ uri: g.photo }}
                  style={{ height: 180, borderRadius: 8 }}
                  resizeMode="contain"
                />
              )}
              <Text style={native.heading}>{g.name}</Text>
              <PhotoButton
                onPhoto={(photo) =>
                  update((s) => ({
                    ...s,
                    wardrobe: s.wardrobe.map((x) =>
                      x.id === g.id ? { ...x, photo } : x,
                    ),
                  }))
                }
              />
              <Text style={native.muted}>
                {g.category} · {g.wears} wears ·{" "}
                {g.laundry ? "Laundry" : "Ready"}
              </Text>
              <NativeButton
                text={
                  state.outfits[outfitDate]?.includes(g.id)
                    ? "Selected ✓"
                    : "Pick for outfit"
                }
                onPress={() => {
                  if (g.laundry)
                    return Alert.alert(
                      "In laundry",
                      "Mark clean before picking this piece.",
                    );
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(outfitDate)) return;
                  update((s) => {
                    const ids = s.outfits[outfitDate] ?? [];
                    s.outfits[outfitDate] = ids.includes(g.id)
                      ? ids.filter((id) => id !== g.id)
                      : [...ids, g.id];
                    return s;
                  });
                }}
              />
              <NativeButton
                text={g.laundry ? "Mark washed" : "Send to laundry"}
                onPress={() =>
                  update((s) => {
                    const item = s.wardrobe.find((x) => x.id === g.id)!;
                    item.laundry = !item.laundry;
                    if (!item.laundry) item.cleanedAt = today;
                    return s;
                  })
                }
              />
            </View>
          ))}
          <NativeButton
            text={"Log outfit worn " + outfitDate}
            onPress={() => update((s) => logWear(s, outfitDate))}
          />
        </>
      )}
      {screen === "Events" && (
        <>
          <NativeForm
            title="A moment to keep"
            fields={[
              { key: "title", label: "Event title" },
              { key: "date", label: "Local date", type: "date", value: today },
              {
                key: "time",
                label: "Local time",
                type: "time",
                value: "09:00",
              },
              { key: "zone", label: "Timezone", value: state.profile.timezone },
              {
                key: "recurrence",
                label: "Repeats",
                options: ["none", "yearly", "monthly", "weekly"],
              },
            ]}
            onSave={(v) => {
              const at = zonedDateTime(
                v.date + "T" + v.time,
                v.zone,
              ).toISOString();
              update((s) => ({
                ...s,
                events: [
                  ...s.events,
                  {
                    id: id(),
                    title: v.title,
                    at,
                    timezone: v.zone,
                    category: "Custom",
                    recurrence: v.recurrence as "none",
                    visibility: "private",
                    reminders: [10080, 1440, 0],
                  },
                ],
              }));
            }}
          />
          {state.events.map((e) => {
            const next = nextOccurrence(e, new Date());
            return (
              <View style={native.card} key={e.id}>
                <Text style={native.heading}>{e.title}</Text>
                <Text style={native.text}>
                  {Math.ceil((+next - Date.now()) / 86400000)} days ·{" "}
                  {next.toLocaleString("en", { timeZone: e.timezone })}
                </Text>
                <Text style={native.muted}>
                  {e.timezone} · {e.recurrence} · Private
                </Text>
                <NativeButton
                  text="Remove event"
                  onPress={() =>
                    update((s) => ({
                      ...s,
                      events: s.events.filter((x) => x.id !== e.id),
                    }))
                  }
                />
              </View>
            );
          })}
        </>
      )}
      {screen === "Finance" && (
        <>
          <NativeSavings state={state} update={update} today={today} />
          <NativeForm
            title="A money entry"
            fields={[
              { key: "name", label: "Entry note" },
              { key: "amount", label: "Amount", type: "number" },
              { key: "currency", label: "Currency", options: currencies },
              {
                key: "kind",
                label: "Type",
                options: ["expense", "income", "saving"],
              },
              {
                key: "category",
                label: "Category",
                options: [
                  "Groceries",
                  "Food out",
                  "Transport",
                  "Rent",
                  "Salary",
                  "Gym",
                  "Savings",
                  "Other",
                ],
              },
            ]}
            onSave={(v) =>
              update((s) => ({
                ...s,
                transactions: [
                  ...s.transactions,
                  {
                    id: id(),
                    date: today,
                    name: v.name,
                    amount: number(v, "amount"),
                    currency: v.currency as "USD",
                    kind: v.kind as "expense",
                    category: v.category,
                  },
                ],
              }))
            }
          />
          {currencyTotals(state.transactions, today.slice(0, 7)).map((t) => (
            <View style={native.card} key={t.currency}>
              <Text style={native.heading}>{t.currency} this month</Text>
              <Text style={native.text}>
                Income {t.income} · spent {t.expense} · saved {t.saving}
              </Text>
            </View>
          ))}
          <NativeForm
            title="A recurring bill or payday"
            fields={[
              { key: "name", label: "Recurring name" },
              { key: "amount", label: "Recurring amount", type: "number" },
              {
                key: "currency",
                label: "Recurring currency",
                options: currencies,
              },
              {
                key: "kind",
                label: "Recurring type",
                options: ["expense", "income", "saving"],
              },
              { key: "category", label: "Recurring category", value: "Rent" },
              { key: "date", label: "Next date", type: "date", value: today },
              {
                key: "cadence",
                label: "Cadence",
                options: ["monthly", "weekly", "biweekly", "yearly"],
              },
            ]}
            onSave={(v) =>
              update((s) => ({
                ...s,
                planning: {
                  ...s.planning,
                  recurring: [
                    ...s.planning.recurring,
                    {
                      id: id(),
                      name: v.name,
                      amount: number(v, "amount"),
                      currency: v.currency as "USD",
                      kind: v.kind as "expense",
                      category: v.category,
                      nextDate: v.date,
                      cadence: v.cadence as "monthly",
                      paidDates: [],
                    },
                  ],
                },
              }))
            }
          />
          {state.planning.recurring.map((r) => (
            <View style={native.card} key={r.id}>
              <Text style={native.text}>
                {r.name} · {r.amount} {r.currency} · due {r.nextDate}
              </Text>
              <NativeButton
                text="Record this occurrence"
                onPress={() => update((s) => payRecurring(s, r.id))}
              />
            </View>
          ))}
          <NativeForm
            title="Monthly budget"
            fields={[
              { key: "category", label: "Budget category", value: "Groceries" },
              {
                key: "currency",
                label: "Budget currency",
                options: currencies,
              },
              { key: "cap", label: "Monthly cap", type: "number" },
            ]}
            onSave={(v) => {
              if (number(v, "cap") <= 0)
                throw Error("Enter a positive budget.");
              update((s) => ({
                ...s,
                planning: {
                  ...s.planning,
                  budgets: [
                    ...s.planning.budgets,
                    {
                      id: id(),
                      category: v.category,
                      currency: v.currency as "USD",
                      cap: number(v, "cap"),
                    },
                  ],
                },
              }));
            }}
          />
          {budgetStatus(state, today.slice(0, 7)).map((b) => (
            <Text style={native.text} key={b.id}>
              {b.category}: {b.spent} / {b.cap} {b.currency}
              {b.remaining < 0 ? " · Over your plan" : ""}
            </Text>
          ))}
        </>
      )}
      {screen === "Travel" && (
        <>
          <NativeVehiclePlans state={state} update={update} today={today} />
          <ForegroundCheckin update={update} />
          <NativeForm
            title="A private trip"
            fields={[
              { key: "title", label: "Trip title" },
              {
                key: "start",
                label: "Trip starts",
                type: "date",
                value: today,
              },
              { key: "end", label: "Trip ends", type: "date", value: today },
              { key: "places", label: "Places" },
              { key: "notes", label: "Trip notes", optional: true },
            ]}
            onSave={(v) => {
              if (v.end < v.start) throw Error("End should follow start.");
              update((s) => ({
                ...s,
                trips: [
                  ...s.trips,
                  {
                    id: id(),
                    title: v.title,
                    start: v.start,
                    end: v.end,
                    places: v.places,
                    notes: v.notes,
                  },
                ],
              }));
            }}
          />
          {state.trips.map((t) => (
            <View style={native.card} key={t.id}>
              <Text style={native.heading}>{t.title}</Text>
              <Text style={native.text}>
                {t.places} · {t.start} → {t.end}
              </Text>
            </View>
          ))}
          <NativeForm
            title="A vehicle"
            fields={[
              { key: "name", label: "Vehicle name" },
              { key: "kind", label: "Vehicle kind", options: ["car", "bike"] },
              {
                key: "odometer",
                label: "Odometer km",
                type: "number",
                value: "0",
              },
            ]}
            onSave={(v) =>
              update((s) => ({
                ...s,
                vehicles: [
                  ...s.vehicles,
                  {
                    id: id(),
                    name: v.name,
                    kind: v.kind as "car",
                    odometer: number(v, "odometer"),
                  },
                ],
              }))
            }
          />
          {!!state.vehicles.length && (
            <NativeForm
              title="Log a drive"
              fields={[
                {
                  key: "vehicle",
                  label: "Vehicle",
                  options: state.vehicles.map((v) => v.name),
                },
                { key: "from", label: "From" },
                { key: "to", label: "To" },
                { key: "km", label: "Distance km", type: "number" },
                { key: "minutes", label: "Duration minutes", type: "number" },
                {
                  key: "cost",
                  label: "Fuel or charge cost",
                  type: "number",
                  value: "0",
                },
                {
                  key: "currency",
                  label: "Drive currency",
                  options: currencies,
                },
              ]}
              onSave={(v) =>
                update((s) => {
                  const driveId = id(),
                    vehicle = s.vehicles.find((x) => x.name === v.vehicle)!;
                  s.drives.push({
                    id: driveId,
                    date: today,
                    vehicleId: vehicle.id,
                    from: v.from,
                    to: v.to,
                    km: number(v, "km"),
                    minutes: number(v, "minutes"),
                    cost: number(v, "cost"),
                    currency: v.currency as "USD",
                  });
                  vehicle.odometer += number(v, "km");
                  if (number(v, "cost"))
                    s.transactions.push({
                      id: "drive:" + driveId,
                      date: today,
                      name: v.from + " → " + v.to,
                      amount: number(v, "cost"),
                      currency: v.currency as "USD",
                      kind: "expense",
                      category: "Transport",
                    });
                  return s;
                })
              }
            />
          )}
          <NativeForm
            title="Label-only location check-in"
            fields={[
              { key: "label", label: "Place label" },
              { key: "note", label: "A note", optional: true },
              {
                key: "hours",
                label: "Visible for hours",
                options: ["1", "4", "24"],
              },
            ]}
            onSave={(v) =>
              update((s) => ({
                ...s,
                checkins: [
                  {
                    id: id(),
                    at: new Date().toISOString(),
                    label: v.label,
                    note: v.note,
                    precision: "label",
                    expiresAt: new Date(
                      Date.now() + number(v, "hours") * 3600000,
                    ).toISOString(),
                    audience: [],
                  },
                  ...s.checkins,
                ],
              }))
            }
          />
          <Text style={native.muted}>
            Label-only uses no GPS. Check-ins are private unless you explicitly
            choose recipients in a connected sharing screen.
          </Text>
          {state.checkins
            .filter((c) => Date.parse(c.expiresAt) > Date.now())
            .map((c) => (
              <Text style={native.text} key={c.id}>
                {c.label} · {c.note}
              </Text>
            ))}
        </>
      )}
      {screen === "Review" && (
        <View style={native.card}>
          <Text style={native.heading}>Your week</Text>
          <Text style={native.text}>
            {stats.week.completed} / {stats.week.goal} complete days ·{" "}
            {stats.proteinDays} protein days
          </Text>
          <Text style={native.text}>
            Level {stats.level} · {stats.xp} XP
          </Text>
          <Text style={native.muted}>
            Badges: {stats.badges.join(", ") || "A fresh beginning"}
          </Text>
        </View>
      )}
      {screen === "Settings" && (
        <NativeForm
          title="Your preferences"
          fields={[
            { key: "name", label: "Your name", value: state.profile.name },
            {
              key: "zone",
              label: "Routine timezone",
              value: state.profile.timezone,
            },
            {
              key: "followZone",
              label: "Follow device timezone",
              options: ["Yes", "No"],
              value: state.planning.followDeviceTimezone ? "Yes" : "No",
            },
            {
              key: "boundary",
              label: "Day boundary hour",
              type: "number",
              value: String(state.profile.boundary),
            },
            {
              key: "kcal",
              label: "Calorie target",
              type: "number",
              value: String(state.profile.kcal),
            },
            {
              key: "protein",
              label: "Protein target",
              type: "number",
              value: String(state.profile.protein),
            },
            {
              key: "water",
              label: "Water target ml",
              type: "number",
              value: String(state.profile.water),
            },
            {
              key: "mode",
              label: "Streak mode",
              options: ["daily", "weekly"],
              value: state.planning.streakMode,
            },
            {
              key: "goal",
              label: "Weekly day goal",
              type: "number",
              value: String(state.planning.weeklyGoal),
            },
            {
              key: "quietStart",
              label: "Quiet hours begin",
              type: "time",
              value: state.profile.quietStart,
            },
            {
              key: "quietEnd",
              label: "Quiet hours end",
              type: "time",
              value: state.profile.quietEnd,
            },
          ]}
          onSave={(v) => {
            const next = parseWorkspace({
              ...state,
              profile: {
                ...state.profile,
                name: v.name,
                timezone: v.zone,
                boundary: number(v, "boundary"),
                kcal: number(v, "kcal"),
                protein: number(v, "protein"),
                water: number(v, "water"),
                quietStart: v.quietStart,
                quietEnd: v.quietEnd,
              },
              planning: {
                ...state.planning,
                streakMode: v.mode,
                weeklyGoal: number(v, "goal"),
                followDeviceTimezone: v.followZone === "Yes",
              },
            });
            update(() => next);
          }}
        />
      )}
      {screen === "Circles" && <NativeCircles />}
    </View>
  );
}
function NativeCircles() {
  const [circles, setCircles] = useState<{ id: string; name: string }[]>([]),
    [feed, setFeed] = useState<
      { id: string; summary: { title?: string }; module: string }[]
    >([]);
  async function refresh() {
    if (!backend)
      return Alert.alert(
        "Connect your account",
        "Configure Supabase and sign in first.",
      );
    const r = await backend.from("circles").select("id,name");
    if (r.error) throw r.error;
    setCircles(r.data);
  }
  return (
    <View>
      <NativeButton
        text="Load my circles"
        onPress={() =>
          void refresh().catch((e) => Alert.alert("Could not load", e.message))
        }
      />
      <NativeForm
        title="Create a private circle"
        fields={[{ key: "name", label: "Circle name" }]}
        onSave={async (v) => {
          if (!backend) throw Error("Configure Supabase first.");
          const {
            data: { user },
          } = await backend.auth.getUser();
          if (!user) throw Error("Sign in first.");
          const r = await backend
            .from("circles")
            .insert({ owner_id: user.id, name: v.name });
          if (r.error) throw r.error;
          await refresh();
        }}
      />
      <NativeForm
        title="Join by invitation"
        fields={[{ key: "code", label: "Invite code" }]}
        onSave={async (v) => {
          if (!backend) throw Error("Configure Supabase first.");
          const r = await backend.rpc("join_circle", { invite: v.code });
          if (r.error) throw r.error;
          await refresh();
        }}
      />
      {circles.map((c) => (
        <View style={native.card} key={c.id}>
          <Text style={native.heading}>{c.name}</Text>
          <Text style={native.muted}>
            Membership grants nothing by default.
          </Text>
          <NativeButton
            text="View granted activity"
            onPress={async () => {
              const r = await backend!
                .from("activity")
                .select("id,module,summary")
                .eq("circle_id", c.id)
                .order("created_at", { ascending: false });
              if (r.error) Alert.alert("Could not load", r.error.message);
              else setFeed(r.data);
            }}
          />
        </View>
      ))}
      {feed.map((a) => (
        <Text key={a.id} style={native.text}>
          {a.summary.title} · {a.module}
        </Text>
      ))}
    </View>
  );
}
