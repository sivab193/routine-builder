import type { State, Tracker } from "./index";
function cell(value: unknown) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function trackerCSV(tracker: Tracker) {
  return [
    [
      "Date",
      ...tracker.fields.map(
        (f) => f.name + (f.unit ? " (" + f.unit + ")" : ""),
      ),
    ],
    ...tracker.entries.map((e) => [
      e.date,
      ...tracker.fields.map((f) => e.values[f.id] ?? ""),
    ]),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
export function workspaceCSV(state: State) {
  const rows: unknown[][] = [["Module", "Record ID", "Date", "Data"]];
  for (const key of [
    "workouts",
    "meals",
    "transactions",
    "events",
    "wardrobe",
    "trips",
    "drives",
    "checkins",
    "trackers",
  ] as const)
    for (const item of state[key])
      rows.push([
        key,
        item.id,
        "date" in item ? item.date : "at" in item ? item.at : "",
        JSON.stringify(item),
      ]);
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
