import catalogue from "../../../data/exercises/exercises.json";
import { trackerBlockComplete } from "./trackers";
import { emptyPlanning, generatedTasks, type Planning } from "./planning";
export * from "./planning";
export * from "./sync";
export * from "./reminders";
export * from "./foods";
export * from "./export";
export { importZeroHour } from "./zerohour";
import { zonedDateTime, localWall } from "./time";
export { zonedDateTime, localWall, quietHours } from "./time";
export { parseWorkspace, workspaceSchema, type Workspace } from "./validation";
export { trackerProgress, trackerBlockComplete } from "./trackers";
export type Module =
  | "gym"
  | "meals"
  | "groceries"
  | "wardrobe"
  | "events"
  | "finance"
  | "travel"
  | "custom";
export const modules: Module[] = [
  "gym",
  "meals",
  "groceries",
  "wardrobe",
  "events",
  "finance",
  "travel",
  "custom",
];
export type Status = "pending" | "done" | "skipped" | "missed";
export interface Block {
  id: string;
  title: string;
  module: Module;
  time: string;
  required: boolean;
  days: number[];
  target?: number;
  templateId?: string;
  strict?: boolean;
  trackerId?: string;
  fieldId?: string;
}
export interface TrackerField {
  id: string;
  name: string;
  type: "number" | "text" | "boolean";
  unit: string;
}
export interface Tracker {
  id: string;
  name: string;
  icon: string;
  fields: TrackerField[];
  goal: number;
  entries: { id: string; date: string; values: Record<string, string> }[];
}
export interface Day {
  date: string;
  blocks: (Block & { status: Status })[];
  rest: boolean;
  frozen?: boolean;
  repaired?: boolean;
}
export interface SetEntry {
  id: string;
  weight: number;
  reps: number;
  done: boolean;
  warmup: boolean;
  rpe?: number;
}
export interface WorkoutExercise {
  superset?: string;
  restSeconds?: number;
  id: string;
  name: string;
  muscle: string;
  sets: SetEntry[];
  note?: string;
}
export interface Workout {
  templateId?: string;
  id: string;
  name: string;
  date: string;
  startedAt: string;
  finishedAt?: string;
  exercises: WorkoutExercise[];
}
export interface Meal {
  photo?: string;
  id: string;
  date: string;
  name: string;
  type: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}
export interface GroceryItem {
  id: string;
  name: string;
  quantity: string;
  checked: boolean;
  category: string;
}
export interface GroceryList {
  id: string;
  name: string;
  items: GroceryItem[];
  completedAt?: string;
}
export interface Garment {
  photo?: string;
  season?: string;
  lastWorn?: string;
  cleanedAt?: string;
  laundryAfter?: number;
  id: string;
  name: string;
  category: string;
  color: string;
  wears: number;
  laundry: boolean;
}
export interface Event {
  id: string;
  title: string;
  at: string;
  timezone: string;
  category: string;
  recurrence: "none" | "yearly" | "monthly" | "weekly";
  visibility: "private" | "public";
  reminders: number[];
}
export interface Transaction {
  id: string;
  date: string;
  name: string;
  amount: number;
  currency: "USD" | "INR";
  kind: "expense" | "income" | "saving";
  category: string;
}
export interface Goal {
  id: string;
  name: string;
  target: number;
  current: number;
  currency: "USD" | "INR";
}
export interface Trip {
  id: string;
  title: string;
  start: string;
  end: string;
  places: string;
  notes: string;
}
export interface Vehicle {
  id: string;
  name: string;
  kind: "car" | "bike";
  odometer: number;
}
export interface Drive {
  id: string;
  date: string;
  vehicleId: string;
  from: string;
  to: string;
  km: number;
  minutes: number;
  cost: number;
  currency: "USD" | "INR";
}
export interface Checkin {
  id: string;
  at: string;
  label: string;
  note: string;
  precision: "area" | "exact" | "label";
  lat?: number;
  lng?: number;
  expiresAt: string;
  audience: string[];
}
export interface Grant {
  scopeId?: string;
  id: string;
  owner: string;
  circle: string;
  module: Module;
  level: "view" | "nudge" | "edit";
  detail: "summary" | "full";
  revoked?: boolean;
}
export interface Circle {
  id: string;
  name: string;
  description: string;
  members: string[];
}
export interface Profile {
  name: string;
  timezone: string;
  boundary: number;
  units: "kg" | "lb";
  enabled: Module[];
  kcal: number;
  protein: number;
  water: number;
  quietStart: string;
  quietEnd: string;
}
export interface State {
  planning: Planning;
  trackers: Tracker[];
  milestones: number[];
  freezeAwards?: string[];
  version: 1;
  profile: Profile;
  blocks: Block[];
  days: Record<string, Day>;
  workouts: Workout[];
  activeWorkout?: Workout;
  meals: Meal[];
  water: Record<string, number>;
  lists: GroceryList[];
  wardrobe: Garment[];
  outfits: Record<string, string[]>;
  events: Event[];
  transactions: Transaction[];
  goals: Goal[];
  trips: Trip[];
  vehicles: Vehicle[];
  drives: Drive[];
  checkins: Checkin[];
  circles: Circle[];
  grants: Grant[];
  freezeBank: number;
  repairs: string[];
  restDays: number[];
}
let idFactory: () => string = () => globalThis.crypto.randomUUID();
export function configureIdFactory(factory: () => string) {
  idFactory = factory;
}
export const uid = () => idFactory();
export function dayKey(now: Date, timezone: string, boundary = 4) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  const date = new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
  if (get("hour") < boundary) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
export function shiftDate(date: string, days: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function generateDay(
  date: string,
  blocks: Block[],
  restDays: number[] = [],
): Day {
  const weekday = new Date(date + "T12:00:00Z").getUTCDay();
  return {
    date,
    rest: restDays.includes(weekday),
    blocks: blocks
      .filter((b) => b.days.includes(weekday))
      .map((b) => ({ ...b, days: [...b.days], status: "pending" })),
  };
}
export function dayComplete(day: Day) {
  return (
    day.rest ||
    (day.blocks.some((b) => b.required) &&
      day.blocks.filter((b) => b.required).every((b) => b.status === "done"))
  );
}
export function progress(day: Day) {
  const r = day.blocks.filter((b) => b.required);
  return day.rest
    ? 100
    : r.length
      ? Math.round(
          (r.filter((b) => b.status === "done").length / r.length) * 100,
        )
      : 0;
}
export function streak(days: Record<string, Day>, today: string) {
  let count = 0,
    cursor = today;
  const current = days[cursor];
  if (
    !current ||
    (!dayComplete(current) && !current.frozen && !current.repaired)
  )
    cursor = shiftDate(cursor, -1);
  for (let i = 0; i < 36600; i++) {
    const d = days[cursor];
    if (!d || (!dayComplete(d) && !d.frozen && !d.repaired)) break;
    if (!d.rest) count++;
    cursor = shiftDate(cursor, -1);
  }
  return count;
}
export function settleMissedDays(state: State, today: string): State {
  const next: State = JSON.parse(JSON.stringify(state));
  const previous = Object.keys(next.days).sort().at(-1);
  if (!previous) return next;
  for (let date = previous; date < today; date = shiftDate(date, 1)) {
    const d = next.days[date] ?? generateDay(date, next.blocks, next.restDays);
    if (!dayComplete(d) && !d.frozen && !d.repaired) {
      d.blocks = d.blocks.map((b) =>
        b.status === "pending" ? { ...b, status: "missed" } : b,
      );
      if (next.freezeBank > 0 && next.planning.streakMode === "daily") {
        d.frozen = true;
        next.freezeBank--;
      }
    }
    next.days[date] = d;
  }
  return next;
}
export function repairDay(state: State, date: string, today: string) {
  const age = (Date.parse(today) - Date.parse(date)) / 86400000;
  const day = state.days[date],
    current = state.days[today];
  const month = today.slice(0, 7);
  if (
    age < 1 ||
    age > 2 ||
    !day ||
    dayComplete(day) ||
    day.frozen ||
    day.repaired ||
    !current ||
    !dayComplete(current) ||
    !current.blocks.some((b) => !b.required && b.status === "done") ||
    state.repairs.includes(month)
  )
    return state;
  return {
    ...state,
    days: { ...state.days, [date]: { ...day, repaired: true } },
    repairs: [...state.repairs, month],
  };
}
export function workoutVolume(w: Workout) {
  return w.exercises.reduce(
    (sum, e) =>
      sum +
      e.sets
        .filter((s) => s.done && !s.warmup)
        .reduce((v, s) => v + s.weight * s.reps, 0),
    0,
  );
}
export function estimated1RM(weight: number, reps: number) {
  return reps > 0 && weight > 0 ? weight * (1 + reps / 30) : 0;
}
export function plates(
  target: number,
  bar = 20,
  available = [25, 20, 15, 10, 5, 2.5, 1.25],
) {
  let remaining = Math.max(0, (target - bar) / 2);
  const result: { weight: number; count: number }[] = [];
  for (const weight of [...available]
    .filter((x) => x > 0)
    .sort((a, b) => b - a)) {
    const count = Math.floor((remaining + 1e-6) / weight);
    if (count) {
      result.push({ weight, count });
      remaining -= count * weight;
    }
  }
  return { plates: result, remainder: remaining * 2 };
}
export function canAccess(
  grants: Grant[],
  owner: string,
  circle: string,
  module: Module,
  level: Grant["level"] = "view",
  detail: Grant["detail"] = "summary",
  scopeId?: string,
) {
  const rank = { view: 1, nudge: 2, edit: 3 };
  return grants.some(
    (g) =>
      g.owner === owner &&
      g.circle === circle &&
      g.module === module &&
      !g.revoked &&
      (!g.scopeId || g.scopeId === scopeId) &&
      rank[g.level] >= rank[level] &&
      (detail === "summary" || g.detail === "full"),
  );
}
export function nextOccurrence(event: Event, now: Date) {
  let d = new Date(event.at);
  if (event.recurrence === "none" || d >= now) return d;
  const wall = localWall(d, event.timezone);
  const [ymd, time] = wall.split("T");
  let calendar = new Date(ymd + "T12:00:00Z");
  const originalDay = calendar.getUTCDate();
  for (let i = 0; d < now && i < 10000; i++) {
    if (event.recurrence === "weekly")
      calendar.setUTCDate(calendar.getUTCDate() + 7);
    else {
      const month =
        calendar.getUTCMonth() + (event.recurrence === "yearly" ? 12 : 1);
      calendar.setUTCDate(1);
      calendar.setUTCMonth(month);
      const last = new Date(
        Date.UTC(calendar.getUTCFullYear(), calendar.getUTCMonth() + 1, 0),
      ).getUTCDate();
      calendar.setUTCDate(Math.min(originalDay, last));
    }
    const date = calendar.toISOString().slice(0, 10);
    try {
      d = zonedDateTime(date + "T" + time, event.timezone);
    } catch {
      d = zonedDateTime(
        date +
          "T" +
          String((Number(time.slice(0, 2)) + 1) % 24).padStart(2, "0") +
          time.slice(2),
        event.timezone,
      );
    }
  }
  return d;
}
export function convertWorkoutUnits<T extends State>(
  state: T,
  units: "kg" | "lb",
): T {
  if (state.profile.units === units) return state;
  const factor = units === "lb" ? 2.2046226218 : 1 / 2.2046226218;
  const convert = (w: Workout) => ({
    ...w,
    exercises: w.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({
        ...s,
        weight: Math.round(s.weight * factor * 1000) / 1000,
      })),
    })),
  });
  return {
    ...state,
    planning: {
      ...state.planning,
      templates: state.planning.templates.map((t) => ({
        ...t,
        exercises: t.exercises.map((e) => ({
          ...e,
          weight: Math.round(e.weight * factor * 1000) / 1000,
        })),
      })),
    },
    profile: { ...state.profile, units },
    workouts: state.workouts.map(convert),
    activeWorkout: state.activeWorkout
      ? convert(state.activeWorkout)
      : undefined,
  };
}
export function currencyTotals(transactions: Transaction[], month: string) {
  return (["USD", "INR"] as const).map((currency) => {
    const entries = transactions.filter(
      (t) => t.currency === currency && t.date.startsWith(month),
    );
    return {
      currency,
      income: entries
        .filter((t) => t.kind === "income")
        .reduce((s, t) => s + t.amount, 0),
      expense: entries
        .filter((t) => t.kind === "expense")
        .reduce((s, t) => s + t.amount, 0),
      saving: entries
        .filter((t) => t.kind === "saving")
        .reduce((s, t) => s + t.amount, 0),
    };
  });
}
export function reconcileDay(state: State, date: string): State {
  const day = state.days[date];
  if (!day) return state;
  const meals = state.meals.filter((m) => m.date === date);
  return {
    ...state,
    days: {
      ...state.days,
      [date]: {
        ...day,
        blocks: [
          ...day.blocks,
          ...generatedTasks(state, date)
            .filter(
              (t) =>
                state.profile.enabled.includes(t.module) &&
                !day.blocks.some((b) => b.id === t.id),
            )
            .map((t) => ({ ...t, status: "pending" as const })),
        ].map((b) => {
          let done = false;
          if (b.module === "gym")
            done = state.workouts.some(
              (w) =>
                w.date === date &&
                w.finishedAt &&
                (!b.strict ||
                  w.templateId === b.templateId ||
                  w.name === b.templateId),
            );
          if (b.module === "meals")
            done = b.title.toLowerCase().includes("protein")
              ? meals.reduce((s, m) => s + m.protein, 0) >=
                (b.target ?? state.profile.protein)
              : meals.length >= (b.target ?? 3);
          if (b.module === "groceries")
            done = state.lists.some((l) => l.completedAt === date);
          if (b.module === "wardrobe") done = !!state.outfits[date]?.length;
          if (b.trackerId)
            done = trackerBlockComplete(b, state.trackers ?? [], date);
          if (b.id.startsWith("due:"))
            done = !!state.planning.recurring.find(
              (r) => r.id === b.id.slice(4) && r.nextDate > date,
            );
          return done ? { ...b, status: "done" } : b;
        }),
      },
    },
  };
}
export function awardCompletion<T extends State>(state: T, today: string): T {
  const day = state.days[today];
  if (!day || day.rest || !dayComplete(day)) return state;
  const count = streak(state.days, today),
    key = `${today}:${count}`;
  if (
    count === 0 ||
    count % 7 !== 0 ||
    (state.freezeAwards ?? []).includes(key)
  )
    return state;
  return {
    ...state,
    freezeBank: Math.min(3, state.freezeBank + 1),
    milestones: Array.from(new Set([...state.milestones, count])),
    freezeAwards: [...(state.freezeAwards ?? []), key],
  };
}
export function initialState(): State {
  return {
    planning: emptyPlanning(),
    trackers: [],
    milestones: [],
    freezeAwards: [],
    version: 1,
    profile: {
      name: "Sivaganesh",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      boundary: 4,
      units: "kg",
      enabled: [...modules],
      kcal: 2200,
      protein: 140,
      water: 2500,
      quietStart: "22:00",
      quietEnd: "08:00",
    },
    blocks: [
      {
        id: "breakfast",
        title: "Fuel your morning",
        module: "meals",
        time: "08:30",
        required: true,
        days: [0, 1, 2, 3, 4, 5, 6],
        target: 3,
      },
      {
        id: "focus",
        title: "Make room for deep work",
        module: "custom",
        time: "10:00",
        required: true,
        days: [1, 2, 3, 4, 5],
      },
      {
        id: "workout",
        title: "A little stronger",
        module: "gym",
        time: "18:00",
        required: true,
        days: [1, 3, 5],
      },
      {
        id: "outfit",
        title: "Set out tomorrow’s outfit",
        module: "wardrobe",
        time: "21:00",
        required: false,
        days: [0, 1, 2, 3, 4, 5, 6],
      },
    ],
    days: {},
    workouts: [],
    meals: [],
    water: {},
    lists: [{ id: "weekly", name: "Weekly essentials", items: [] }],
    wardrobe: [],
    outfits: {},
    events: [],
    transactions: [],
    goals: [],
    trips: [],
    vehicles: [],
    drives: [],
    checkins: [],
    circles: [],
    grants: [],
    freezeBank: 0,
    repairs: [],
    restDays: [0],
  };
}
export const exercises = catalogue;
export * from './native';
