import type { State } from "./index";
import {
  dayKey,
  shiftDate,
  generateDay,
  dayComplete,
  nextOccurrence,
} from "./index";
import { quietHours, localWall, zonedDateTime } from "./time";
export interface Reminder {
  id: string;
  kind: "routine" | "events" | "streak" | "groceries";
  title: string;
  body: string;
  at: string;
  deepLink: string;
  channel: "local" | "email" | "push";
}
export function afterQuietHours(
  at: Date,
  timezone: string,
  start: string,
  end: string,
): Date {
  if (!quietHours(at, timezone, start, end)) return at;
  const wall = localWall(at, timezone),
    date = wall.slice(0, 10),
    clock = wall.slice(11);
  const endDate = start > end && clock >= start ? shiftDate(date, 1) : date;
  for (let hours = 0; hours < 4; hours++) {
    const target = new Date(endDate + "T" + end + ":00Z");
    target.setUTCHours(target.getUTCHours() + hours);
    try {
      return zonedDateTime(target.toISOString().slice(0, 16), timezone);
    } catch {}
  }
  throw Error("Could not resolve quiet-hour end.");
}
export function planReminders(
  state: State,
  from: Date,
  until: Date,
): Reminder[] {
  const prefs = state.planning.notificationPrefs,
    zone = state.profile.timezone,
    channel = prefs.channels[0] ?? "local",
    results: Reminder[] = [];
  const add = (r: Omit<Reminder, "channel">) => {
    const at = afterQuietHours(
      new Date(r.at),
      zone,
      state.profile.quietStart,
      state.profile.quietEnd,
    );
    if (at >= from && at <= until)
      results.push({ ...r, at: at.toISOString(), channel });
  };
  const first = dayKey(from, zone, state.profile.boundary),
    last = dayKey(until, zone, state.profile.boundary);
  for (let date = first; date <= last; date = shiftDate(date, 1)) {
    const day =
      state.days[date] ?? generateDay(date, state.blocks, state.restDays);
    if (prefs.routine && !day.rest)
      for (const b of day.blocks.filter(
        (b) =>
          b.status === "pending" && state.profile.enabled.includes(b.module),
      )) {
        const calendar =
          Number(b.time.slice(0, 2)) < state.profile.boundary
            ? shiftDate(date, 1)
            : date;
        try {
          add({
            id: `routine:${date}:${b.id}`,
            kind: "routine",
            title: b.title,
            body: "A little room for your next routine block.",
            at: zonedDateTime(calendar + "T" + b.time, zone).toISOString(),
            deepLink: "/?screen=today",
          });
        } catch {}
      }
    if (prefs.streak && !day.rest && !dayComplete(day)) {
      try {
        add({
          id: `streak:${date}`,
          kind: "streak",
          title: "Your rhythm, at your pace",
          body: `${day.blocks.filter((b) => b.required && b.status !== "done").length} required blocks left. A little progress is welcome.`,
          at: zonedDateTime(date + "T20:00", zone).toISOString(),
          deepLink: "/?screen=today",
        });
      } catch {}
    }
    if (
      prefs.groceries &&
      state.planning.pantry.some(
        (p) => p.low || shiftDate(p.lastBought, p.cadenceDays) <= date,
      )
    ) {
      try {
        add({
          id: `groceries:${date}`,
          kind: "groceries",
          title: "A few essentials may be due",
          body: "Your pantry has items ready to restock.",
          at: zonedDateTime(date + "T10:00", zone).toISOString(),
          deepLink: "/?screen=groceries",
        });
      } catch {}
    }
  }
  if (prefs.events)
    for (const event of state.events) {
      let occurrence = nextOccurrence(event, new Date(+from - 86400000));
      for (
        let count = 0;
        count < 30 &&
        +occurrence <= +until + Math.max(...event.reminders, 0) * 60000;
        count++
      ) {
        for (const offset of event.reminders) {
          const at = new Date(+occurrence - offset * 60000);
          if (+at >= +from - 86400000)
            add({
              id: `event:${event.id}:${occurrence.toISOString()}:${offset}`,
              kind: "events",
              title: event.title,
              body: offset
                ? `${Math.round((offset / 1440) * 10) / 10} days to go. Anything to get ready?`
                : "The moment is here.",
              at: at.toISOString(),
              deepLink: "/?screen=events",
            });
        }
        if (event.recurrence === "none") break;
        occurrence = nextOccurrence(event, new Date(+occurrence + 1));
      }
    }
  return [
    ...new Map(
      results
        .filter((r) => !state.planning.remindersSeen.includes(r.id))
        .map((r) => [r.id, r]),
    ).values(),
  ].sort((a, b) => a.at.localeCompare(b.at));
}
