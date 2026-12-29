import type { Tracker, Block } from "./index";
export function trackerProgress(
  tracker: Tracker,
  date: string,
  fieldId = tracker.fields[0]?.id,
) {
  const field = tracker.fields.find((f) => f.id === fieldId);
  const entries = tracker.entries.filter((e) => e.date === date);
  if (field?.type === "number")
    return entries.reduce(
      (sum, e) => sum + (Number(e.values[fieldId]) || 0),
      0,
    );
  if (field?.type === "boolean")
    return entries.filter((e) => e.values[fieldId] === "Yes").length;
  return entries.length;
}
export function trackerBlockComplete(
  block: Block,
  trackers: Tracker[],
  date: string,
) {
  if (!block.trackerId) return false;
  const tracker = trackers.find((t) => t.id === block.trackerId);
  return (
    !!tracker &&
    trackerProgress(tracker, date, block.fieldId) >=
      (block.target ?? tracker.goal ?? 1)
  );
}
