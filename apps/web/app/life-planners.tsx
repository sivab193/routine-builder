"use client";
import { useState } from "react";
import {
  uid,
  shiftDate,
  logWear,
  payRecurring,
  budgetStatus,
  fuelEfficiency,
  zonedDateTime,
  weekProgress,
  weeklyStreak,
  personalStats,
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
export function WardrobePlanner({
  state,
  update,
  today,
}: {
  state: State;
  update: Update;
  today: string;
}) {
  const [date, setDate] = useState(shiftDate(today, 1));
  return (
    <div className="module-extension">
      <div className="section-title spaced">
        <h2>Plan an outfit</h2>
        <input
          aria-label="Outfit date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="cards-grid">
        {state.wardrobe.map((g) => (
          <section className="card padded" key={g.id}>
            {g.photo && (
              <img className="wardrobe-photo" src={g.photo} alt={g.name} />
            )}
            <h3>{g.name}</h3>
            <p>
              {g.season ?? "All seasons"} · last worn {g.lastWorn ?? "not yet"}{" "}
              · {g.laundry ? "In laundry" : "Ready to wear"}
            </p>
            <PhotoInput
              label={`Photo for ${g.name}`}
              onPhoto={(photo) =>
                update((s) => ({
                  ...s,
                  wardrobe: s.wardrobe.map((x) =>
                    x.id === g.id ? { ...x, photo } : x,
                  ),
                }))
              }
            />
            <div className="button-row">
              <button
                className="button secondary"
                disabled={g.laundry}
                onClick={() =>
                  update((s) => {
                    const ids = s.outfits[date] ?? [];
                    s.outfits[date] = ids.includes(g.id)
                      ? ids.filter((id) => id !== g.id)
                      : [...ids, g.id];
                    return s;
                  })
                }
              >
                {state.outfits[date]?.includes(g.id)
                  ? "✓ Selected"
                  : "Pick for " + date}
              </button>
              {g.laundry && (
                <button
                  className="text-button"
                  onClick={() =>
                    update((s) => {
                      const x = s.wardrobe.find((x) => x.id === g.id)!;
                      x.laundry = false;
                      x.cleanedAt = today;
                      return s;
                    })
                  }
                >
                  Washed & ready
                </button>
              )}
            </div>
            <label className="field">
              Laundry after wears
              <input
                type="number"
                min="1"
                max="30"
                value={g.laundryAfter ?? 3}
                onChange={(e) =>
                  update((s) => {
                    s.wardrobe.find((x) => x.id === g.id)!.laundryAfter =
                      Math.max(1, Number(e.target.value));
                    return s;
                  })
                }
              />
            </label>
            <label className="field">
              Season
              <select
                value={g.season ?? "All seasons"}
                onChange={(e) =>
                  update((s) => {
                    s.wardrobe.find((x) => x.id === g.id)!.season =
                      e.target.value;
                    return s;
                  })
                }
              >
                {["All seasons", "Summer", "Winter", "Spring", "Autumn"].map(
                  (v) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
            </label>
          </section>
        ))}
      </div>
      <div className="button-row">
        <button
          className="button"
          disabled={!state.outfits[date]?.length || date > today}
          onClick={() => update((s) => logWear(s, date))}
        >
          Log wear for {date}
        </button>
      </div>
      <section className="card padded spaced">
        <h3>Wear history</h3>
        {state.planning.wears
          .slice()
          .reverse()
          .slice(0, 30)
          .map((w) => (
            <div className="list-row" key={w.id}>
              <strong className="grow">
                {state.wardrobe.find((g) => g.id === w.garmentId)?.name ??
                  "Removed item"}
              </strong>
              <small>{w.date}</small>
            </div>
          ))}
      </section>
    </div>
  );
}
export function FinancePlanner({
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
        <h2>Recurring money & monthly budgets</h2>
      </div>
      <EntryForm
        title="Add salary, rent or another recurring entry"
        onSave={(f) =>
          update((s) => ({
            ...s,
            planning: {
              ...s.planning,
              recurring: [
                ...s.planning.recurring,
                {
                  id: uid(),
                  name: value(f, "name"),
                  amount: number(f, "amount"),
                  currency: value(f, "currency") as "USD",
                  kind: value(f, "kind") as "expense",
                  category: value(f, "category"),
                  nextDate: value(f, "date"),
                  cadence: value(f, "cadence") as "monthly",
                  paidDates: [],
                },
              ],
            },
          }))
        }
      >
        <Input label="Recurring entry name" name="name" />
        <Input
          label="Recurring amount"
          name="amount"
          type="number"
          min={0.01}
        />
        <Choice
          label="Recurring currency"
          name="currency"
          values={["USD", "INR"]}
        />
        <Choice
          label="Recurring type"
          name="kind"
          values={["expense", "income", "saving"]}
        />
        <Choice
          label="Recurring category"
          name="category"
          values={[
            "Rent",
            "Salary",
            "Subscriptions",
            "Groceries",
            "Food out",
            "Transport",
            "Gym",
            "Shopping",
            "Savings",
            "Other",
          ]}
        />
        <Choice
          label="Cadence"
          name="cadence"
          values={["monthly", "weekly", "biweekly", "yearly"]}
        />
        <Input label="Next due date" name="date" type="date" value={today} />
      </EntryForm>
      <section className="card padded">
        {state.planning.recurring.map((r) => (
          <div className="list-row" key={r.id}>
            <div className="grow">
              <strong>{r.name}</strong>
              <p>
                {r.amount} {r.currency} · {r.cadence} · due {r.nextDate}
              </p>
            </div>
            <button
              className="button secondary"
              onClick={() => update((s) => payRecurring(s, r.id))}
            >
              Record {r.kind === "income" ? "received" : "paid"}
            </button>
            <button
              className="text-button"
              onClick={() =>
                update((s) => ({
                  ...s,
                  planning: {
                    ...s.planning,
                    recurring: s.planning.recurring.filter(
                      (x) => x.id !== r.id,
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
      <EntryForm
        title="Set a soft monthly budget"
        onSave={(f) =>
          update((s) => ({
            ...s,
            planning: {
              ...s.planning,
              budgets: [
                ...s.planning.budgets.filter(
                  (b) =>
                    !(
                      b.category === value(f, "category") &&
                      b.currency === value(f, "currency")
                    ),
                ),
                {
                  id: uid(),
                  category: value(f, "category"),
                  currency: value(f, "currency") as "USD",
                  cap: number(f, "cap"),
                },
              ],
            },
          }))
        }
      >
        <Choice
          label="Budget category"
          name="category"
          values={[
            "Groceries",
            "Food out",
            "Transport",
            "Gym",
            "Shopping",
            "Rent",
            "Subscriptions",
            "Other",
          ]}
        />
        <Choice
          label="Budget currency"
          name="currency"
          values={["USD", "INR"]}
        />
        <Input label="Monthly budget cap" name="cap" type="number" min={1} />
      </EntryForm>
      <div className="cards-grid">
        {budgetStatus(state, today.slice(0, 7)).map((b) => (
          <section className="card padded" key={b.id}>
            <h3>
              {b.category} · {b.currency}
            </h3>
            <p>
              {b.spent.toLocaleString()} / {b.cap.toLocaleString()}
            </p>
            <div className="bar">
              <i
                style={{
                  width: Math.min(100, b.percent) + "%",
                  background: b.percent > 100 ? "#efa76d" : undefined,
                }}
              />
            </div>
            <small>
              {b.remaining < 0
                ? `${Math.abs(b.remaining)} over your plan. Just a heads-up.`
                : `${b.remaining} room left this month.`}
            </small>
          </section>
        ))}
      </div>
    </div>
  );
}
export function TravelPlanner({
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
        <h2>Fuel, maintenance & itinerary</h2>
      </div>
      {!!state.vehicles.length && (
        <>
          <EntryForm
            title="Log a fuel fill"
            onSave={(f) => {
              const vehicle = state.vehicles.find(
                  (v) => v.name === value(f, "vehicle"),
                )!,
                odometer = number(f, "odometer");
              if (
                odometer <
                Math.max(
                  ...state.planning.fuel
                    .filter((l) => l.vehicleId === vehicle.id)
                    .map((l) => l.odometer),
                  0,
                )
              )
                throw Error("Odometer must follow the previous fuel log.");
              update((s) => {
                const id = uid();
                s.planning.fuel.push({
                  id,
                  vehicleId: vehicle.id,
                  date: value(f, "date"),
                  odometer,
                  litres: number(f, "litres"),
                  cost: number(f, "cost"),
                  currency: value(f, "currency") as "USD",
                  fullTank: f.get("full") === "on",
                });
                s.vehicles.find((v) => v.id === vehicle.id)!.odometer =
                  Math.max(vehicle.odometer, odometer);
                if (number(f, "cost"))
                  s.transactions.push({
                    id: "fuel:" + id,
                    date: value(f, "date"),
                    name: "Fuel · " + vehicle.name,
                    amount: number(f, "cost"),
                    currency: value(f, "currency") as "USD",
                    kind: "expense",
                    category: "Transport",
                  });
                return s;
              });
            }}
          >
            <Choice
              label="Fuel vehicle"
              name="vehicle"
              values={state.vehicles.map((v) => v.name)}
            />
            <Input label="Fill date" name="date" type="date" value={today} />
            <Input label="Fuel odometer (km)" name="odometer" type="number" />
            <Input label="Fuel litres" name="litres" type="number" min={0.01} />
            <Input label="Fuel cost" name="cost" type="number" />
            <Choice
              label="Fuel currency"
              name="currency"
              values={["USD", "INR"]}
            />
            <label className="check-label">
              <input type="checkbox" name="full" defaultChecked />
              Filled to a full tank
            </label>
          </EntryForm>
          <div className="cards-grid">
            {state.vehicles.map((v) => {
              const efficiency = fuelEfficiency(state.planning.fuel, v.id);
              return (
                <section className="card padded" key={v.id}>
                  <h3>{v.name}</h3>
                  <p>
                    {efficiency
                      ? `${efficiency.kmPerLitre.toFixed(2)} km/L · ${efficiency.litresPer100km.toFixed(2)} L/100km`
                      : "Two full-tank readings reveal your efficiency."}
                  </p>
                </section>
              );
            })}
          </div>
          <EntryForm
            title="Remember vehicle maintenance"
            onSave={(f) => {
              if (!value(f, "date") && !value(f, "km"))
                throw Error("Set a date or an odometer target.");
              update((s) => ({
                ...s,
                planning: {
                  ...s.planning,
                  maintenance: [
                    ...s.planning.maintenance,
                    {
                      id: uid(),
                      vehicleId: s.vehicles.find(
                        (v) => v.name === value(f, "vehicle"),
                      )!.id,
                      title: value(f, "title"),
                      dueDate: value(f, "date") || undefined,
                      dueKm: value(f, "km") ? number(f, "km") : undefined,
                      done: false,
                    },
                  ],
                },
              }));
            }}
          >
            <Choice
              label="Maintenance vehicle"
              name="vehicle"
              values={state.vehicles.map((v) => v.name)}
            />
            <Input label="Maintenance task" name="title" />
            <Input
              label="Maintenance due date"
              name="date"
              type="date"
              required={false}
            />
            <Input
              label="Due odometer (km)"
              name="km"
              type="number"
              required={false}
            />
          </EntryForm>
          {state.planning.maintenance.map((m) => (
            <div className="card list-row" key={m.id}>
              <div className="grow">
                <strong>{m.title}</strong>
                <p>
                  {state.vehicles.find((v) => v.id === m.vehicleId)?.name} ·{" "}
                  {m.dueDate ?? "Odometer reminder"} · {m.dueKm ?? "—"} km
                </p>
              </div>
              <button
                className="text-button"
                onClick={() =>
                  update((s) => {
                    const item = s.planning.maintenance.find(
                      (x) => x.id === m.id,
                    )!;
                    item.done = !item.done;
                    return s;
                  })
                }
              >
                {m.done ? "Completed ✓" : "Mark complete"}
              </button>
            </div>
          ))}
        </>
      )}
      {!!state.trips.length && (
        <EntryForm
          title="Add an itinerary item"
          onSave={(f) => {
            const at = zonedDateTime(
              value(f, "at"),
              value(f, "timezone"),
            ).toISOString();
            update((s) => {
              const id = uid();
              s.planning.itinerary.push({
                id,
                tripId: s.trips.find((t) => t.title === value(f, "trip"))!.id,
                title: value(f, "title"),
                kind: value(f, "kind") as "flight",
                at,
                timezone: value(f, "timezone"),
                notes: value(f, "notes"),
              });
              s.events.push({
                id: "itinerary:" + id,
                title: value(f, "title"),
                at,
                timezone: value(f, "timezone"),
                category: "Trip",
                recurrence: "none",
                visibility: "private",
                reminders: [1440, 120],
              });
              return s;
            });
          }}
        >
          <Choice
            label="Itinerary trip"
            name="trip"
            values={state.trips.map((t) => t.title)}
          />
          <Input label="Itinerary title" name="title" />
          <Choice
            label="Itinerary kind"
            name="kind"
            values={["flight", "train", "hotel", "activity"]}
          />
          <Input label="Itinerary local time" name="at" type="datetime-local" />
          <Input
            label="Itinerary timezone"
            name="timezone"
            value={state.profile.timezone}
          />
          <Input label="Itinerary details" name="notes" required={false} />
        </EntryForm>
      )}
      {state.planning.itinerary.map((i) => (
        <section className="card list-row" key={i.id}>
          <div className="grow">
            <h3>{i.title}</h3>
            <p>
              {i.kind} ·{" "}
              {new Date(i.at).toLocaleString("en", { timeZone: i.timezone })} ·{" "}
              {i.timezone}
            </p>
            <p>{i.notes}</p>
          </div>
        </section>
      ))}
    </div>
  );
}
export function ReviewDetails({
  state,
  today,
}: {
  state: State;
  today: string;
}) {
  const stats = personalStats(state, today);
  return (
    <div className="module-extension">
      <div className="metrics">
        <section className="card metric">
          <span>This week</span>
          <strong>
            {stats.week.completed} / {stats.week.goal}
            <small>days</small>
          </strong>
        </section>
        <section className="card metric">
          <span>Protein days</span>
          <strong>
            {stats.proteinDays}
            <small>of 7</small>
          </strong>
        </section>
        <section className="card metric">
          <span>Your level</span>
          <strong>
            {stats.level}
            <small>{stats.xp} XP</small>
          </strong>
        </section>
      </div>
      <section className="card padded">
        <h3>Milestones worth keeping</h3>
        <div className="badges">
          {[7, 30, 100, 365].map((n) => (
            <span className={stats.badges.includes(n) ? "earned" : ""} key={n}>
              {n} days{stats.badges.includes(n) ? " ✓" : ""}
            </span>
          ))}
        </div>
        <p>
          Optional blocks earn 20 XP, complete routine days 100 XP, and finished
          workouts 30 XP. Levels are cosmetic.
        </p>
      </section>
    </div>
  );
}
export function RoutinePreferences({
  state,
  update,
}: {
  state: State;
  update: Update;
}) {
  return (
    <EntryForm
      title="A rhythm with room for life"
      onSave={(f) =>
        update((s) => ({
          ...s,
          planning: {
            ...s.planning,
            streakMode: value(f, "mode") as "daily",
            weeklyGoal: number(f, "goal"),
            followDeviceTimezone: f.get("timezone") === "on",
          },
        }))
      }
    >
      <Choice
        label="Streak style"
        name="mode"
        values={["daily", "weekly"]}
        value={state.planning.streakMode}
      />
      <Input
        label="Weekly completion goal"
        name="goal"
        type="number"
        min={1}
        value={state.planning.weeklyGoal}
      />
      <label className="check-label">
        <input
          type="checkbox"
          name="timezone"
          defaultChecked={state.planning.followDeviceTimezone}
        />
        Follow my device timezone when I travel
      </label>
    </EntryForm>
  );
}
