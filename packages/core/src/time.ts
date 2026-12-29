/** Interpret a wall-clock timestamp in an IANA timezone. Reject DST gaps. */
export function zonedDateTime(wall: string, timezone: string): Date {
  const [date, time] = wall.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const toWall = (instant: number) => {
    const parts = formatter.formatToParts(new Date(instant));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour"),
      get("minute"),
    );
  };
  let candidate = target;
  for (let i = 0; i < 5; i++) {
    const difference = target - toWall(candidate);
    if (!difference) return new Date(candidate);
    candidate += difference;
  }
  throw new Error(
    "That local time does not exist because of daylight saving. Choose another time.",
  );
}
export function localWall(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
export function quietHours(
  now: Date,
  timezone: string,
  start: string,
  end: string,
) {
  if (start === end) return false;
  const time = localWall(now, timezone).split("T")[1];
  return start < end
    ? time >= start && time < end
    : time >= start || time < end;
}
