import {
  dayKey,
  shiftDate,
  generateDay,
  progress,
  streak,
  weeklyStreak,
  nextOccurrence,
  type State,
  type Block,
  type Tracker,
  type Module,
} from "./index";

/** Edits templates only: already generated day snapshots keep their original rules. */
export function editRoutine(
  state: State,
  id: string,
  patch: Partial<Block>,
): State {
  const block = state.blocks.find((b) => b.id === id);
  if (!block) throw Error("Routine block not found.");
  const next = { ...block, ...patch, id };
  if (
    !next.title.trim() ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.time) ||
    !next.days.length ||
    next.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
  )
    throw Error("Check the title, time and weekdays.");
  if (
    next.target !== undefined &&
    (!Number.isFinite(next.target) || next.target < 0)
  )
    throw Error("Use a non-negative target.");
  if (
    next.trackerId &&
    !state.trackers.some(
      (t) =>
        t.id === next.trackerId && t.fields.some((f) => f.id === next.fieldId),
    )
  )
    throw Error("Choose an existing tracker field.");
  return {
    ...state,
    blocks: state.blocks.map((b) => (b.id === id ? next : b)),
  };
}
export function editTrackerField(
  tracker: Tracker,
  id: string,
  patch: Partial<Tracker["fields"][number]>,
): Tracker {
  const old = tracker.fields.find((f) => f.id === id);
  if (!old) throw Error("Field not found.");
  if (
    patch.type &&
    patch.type !== old.type &&
    tracker.entries.some((e) => e.values[id] !== undefined)
  )
    throw Error(
      "Keep the type of a field with history; add a new field instead.",
    );
  const field = { ...old, ...patch, id };
  if (!field.name.trim()) throw Error("Give the field a name.");
  return {
    ...tracker,
    fields: tracker.fields.map((f) => (f.id === id ? field : f)),
  };
}
export function trackerEntryValues(
  tracker: Tracker,
  values: Record<string, string>,
) {
  const result: Record<string, string> = {};
  for (const f of tracker.fields) {
    const v = values[f.id]?.trim();
    if (!v) throw Error("Fill " + f.name + ".");
    if (f.type === "number" && (!Number.isFinite(Number(v)) || Number(v) < 0))
      throw Error("Use a non-negative number for " + f.name + ".");
    if (f.type === "boolean" && !["Yes", "No"].includes(v))
      throw Error("Choose Yes or No for " + f.name + ".");
    result[f.id] = v;
  }
  return result;
}
/** Count scheduled successful module days. Unscheduled/rest days are neutral. */
export function moduleStreak(state: State, today: string, modules: Module[]) {
  let count = 0;
  const dates = Object.keys(state.days).sort();
  if (!dates.length) return 0;
  const earliest = dates[0];
  for (let date = today; date >= earliest; date = shiftDate(date, -1)) {
    const day = state.days[date];
    if (!day) {
      if (date !== today) break;
      continue;
    }
    if (day.rest) continue;
    const groups = modules.map((m) => day.blocks.filter((b) => b.module === m));
    if (groups.some((g) => !g.length)) continue;
    const done = groups.every((g) => {
      const required = g.filter((b) => b.required);
      return (required.length ? required : g).every((b) => b.status === "done");
    });
    if (done) count++;
    else if (date !== today) break;
  }
  return count;
}
export interface WidgetPreferences {
  enabled: boolean;
  showTitles: boolean;
  eventId: string;
}
export const defaultWidgetPreferences: WidgetPreferences = {
  enabled: false,
  showTitles: false,
  eventId: "",
};
export interface WidgetSnapshot {
  enabled: boolean;
  date: string;
  validUntil: string;
  progress: number;
  streak: number;
  streakUnit: "day" | "week";
  next: string;
  eventTitle: string;
  eventAt: string;
  eventRemaining: string;
}
export function widgetSnapshot(
  state: State,
  prefs: WidgetPreferences,
  now = new Date(),
): WidgetSnapshot {
  const date = dayKey(now, state.profile.timezone, state.profile.boundary),
    day = state.days[date] ?? generateDay(date, state.blocks, state.restDays);
  // A conservative expiry prevents yesterday's completion from being shown as today's.
  let expires = new Date(+now + 60 * 60000);
  if (
    dayKey(expires, state.profile.timezone, state.profile.boundary) !== date
  ) {
    let low = +now,
      high = +expires;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (
        dayKey(
          new Date(middle),
          state.profile.timezone,
          state.profile.boundary,
        ) === date
      )
        low = middle;
      else high = middle;
    }
    expires = new Date(high);
  }
  const hidden: WidgetSnapshot = {
    enabled: false,
    date,
    validUntil: expires.toISOString(),
    progress: 0,
    streak: 0,
    streakUnit: "day",
    next: "Open Routine Builder",
    eventTitle: "Choose a countdown in the app",
    eventAt: "",
    eventRemaining: "",
  };
  if (!prefs.enabled) return hidden;
  const event = state.events.find((e) => e.id === prefs.eventId),
    at = event ? nextOccurrence(event, now) : null,
    hours = at ? Math.ceil(Math.abs(+at - +now) / 3600000) : 0;
  return {
    ...hidden,
    enabled: true,
    progress: Math.round(progress(day)),
    streak:
      state.planning.streakMode === "weekly"
        ? weeklyStreak(state.days, date, state.planning.weeklyGoal)
        : streak(state.days, date),
    streakUnit: state.planning.streakMode === "weekly" ? "week" : "day",
    next: prefs.showTitles
      ? (day.blocks.find((b) => b.status === "pending")?.title ??
        "A little room to breathe")
      : "Open your next routine block",
    eventTitle: event
      ? prefs.showTitles
        ? event.title
        : "Your chosen moment"
      : "Choose a countdown in the app",
    eventAt: at?.toISOString() ?? "",
    eventRemaining: at
      ? `${Math.floor(hours / 24)} days · ${hours % 24} hours ${+at < +now ? "since" : "to go"}`
      : "",
  };
}
export function readableWidget(
  snapshot: WidgetSnapshot | null,
  now = new Date(),
): WidgetSnapshot | null {
  return snapshot?.enabled &&
    Number.isFinite(Date.parse(snapshot.validUntil)) &&
    Date.parse(snapshot.validUntil) > +now
    ? snapshot
    : null;
}
