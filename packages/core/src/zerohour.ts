import type { Event } from "./index";
import { zonedDateTime } from "./time";
export interface LegacyEvent {
  id?: string;
  title: string;
  date: string;
  timezone?: string;
  category?: string;
  displayFormat?: string;
  isPublic?: boolean;
  userId?: string;
}
/** Import an explicit export only. Never fetches Firebase or changes the original. */
export function importZeroHour(input: unknown, timezone = "UTC"): Event[] {
  if (!Array.isArray(input))
    throw Error("Expected a JSON array of ZeroHour events.");
  return input.map((raw: LegacyEvent, i) => {
    if (!raw || typeof raw.title !== "string" || typeof raw.date !== "string")
      throw Error(`Event ${i + 1} needs a title and date.`);
    const zone = raw.timezone ?? timezone;
    new Intl.DateTimeFormat("en", { timeZone: zone });
    const at = /[zZ]$|[+-]\d\d:\d\d$/.test(raw.date)
      ? new Date(raw.date)
      : zonedDateTime(raw.date, zone);
    if (!Number.isFinite(+at)) throw Error(`Invalid date for ${raw.title}`);
    return {
      id: raw.id ? "zerohour-" + raw.id : globalThis.crypto.randomUUID(),
      title: raw.title,
      at: at.toISOString(),
      timezone: zone,
      category: raw.category ?? "Custom",
      recurrence: "none",
      visibility: "private",
      reminders: [10080, 1440, 0],
    };
  });
}
