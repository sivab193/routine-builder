import { initialState, type State } from "./index";
import { parseWorkspace } from "./validation";
export interface SyncRow {
  key: string;
  value: unknown | null;
  revision: number;
  change_seq: number;
}
export interface SyncOperation {
  id: string;
  key: string;
  value: unknown | null;
  expectedRevision: number;
}
export interface SyncConflict {
  operation: SyncOperation;
  remote: SyncRow;
}
export interface SyncMetadata {
  owner: string;
  observed: Record<string, unknown>;
  remote: Record<string, SyncRow>;
  outbox: SyncOperation[];
  conflicts: SyncConflict[];
  log: { at: string; message: string }[];
  enabled: boolean;
}
const arrays = [
  "blocks",
  "workouts",
  "meals",
  "wardrobe",
  "events",
  "transactions",
  "goals",
  "trips",
  "vehicles",
  "drives",
  "checkins",
  "circles",
  "grants",
] as const;
const maps = ["days", "water", "outfits"] as const;
const scalars = [
  "version",
  "profile",
  "activeWorkout",
  "freezeBank",
  "repairs",
  "restDays",
  "milestones",
  "freezeAwards",
] as const;
const planningArrays = [
  "templates",
  "bodyweights",
  "recipes",
  "mealPlan",
  "pantry",
  "wears",
  "recurring",
  "budgets",
  "fuel",
  "maintenance",
  "itinerary",
] as const;
const encode = (id: string) => encodeURIComponent(id),
  decode = (id: string) => decodeURIComponent(id);
export function flattenWorkspace(state: State): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of [...arrays, "lists", "trackers"] as const)
    out[`order/${key}`] = state[key].map((item) => item.id);
  for (const key of arrays)
    for (const item of state[key]) out[`${key}/${encode(item.id)}`] = item;
  for (const key of maps)
    for (const [id, value] of Object.entries(state[key]))
      out[`${key}/${encode(id)}`] = value;
  for (const key of scalars)
    if (state[key] !== undefined) out[`settings/${key}`] = state[key];
  for (const list of state.lists) {
    const { items, ...header } = list;
    out[`lists/${encode(list.id)}`] = header;
    out[`order/items/${encode(list.id)}`] = items.map((i) => i.id);
    for (const item of items)
      out[`items/${encode(list.id)}/${encode(item.id)}`] = item;
  }
  for (const tracker of state.trackers) {
    const { entries, ...header } = tracker;
    out[`trackers/${encode(tracker.id)}`] = header;
    out[`order/entries/${encode(tracker.id)}`] = entries.map((i) => i.id);
    for (const entry of entries)
      out[`entries/${encode(tracker.id)}/${encode(entry.id)}`] = entry;
  }
  for (const [key, value] of Object.entries(state.planning)) {
    if (planningArrays.includes(key as (typeof planningArrays)[number]))
      out[`order/planning/${key}`] = (value as { id: string }[]).map(
        (i) => i.id,
      );
    if (planningArrays.includes(key as (typeof planningArrays)[number]))
      for (const item of value as { id: string }[])
        out[`planning/${key}/${encode(item.id)}`] = item;
    else out[`planning/${key}`] = value;
  }
  return JSON.parse(JSON.stringify(out));
}
export function assembleWorkspace(records: Record<string, SyncRow>): State {
  const state = initialState();
  for (const key of arrays) (state[key] as unknown[]) = [];
  state.lists = [];
  state.trackers = [];
  for (const key of maps) (state[key] as Record<string, unknown>) = {};
  for (const key of planningArrays) (state.planning[key] as unknown[]) = [];
  const ordered = Object.entries(records)
    .filter(([, r]) => r.value !== null)
    .sort(([a], [b]) => a.split("/").length - b.split("/").length);
  for (const [key, row] of ordered) {
    const [kind, raw, child] = key.split("/"),
      id = decode(raw ?? "");
    if (kind === "order") continue;
    if (kind === "settings" && scalars.includes(id as (typeof scalars)[number]))
      (state as unknown as Record<string, unknown>)[id] = row.value;
    else if (arrays.includes(kind as (typeof arrays)[number]))
      (state[kind as (typeof arrays)[number]] as unknown[]).push(row.value);
    else if (maps.includes(kind as (typeof maps)[number]))
      (state[kind as (typeof maps)[number]] as Record<string, unknown>)[id] =
        row.value;
    else if (kind === "lists")
      state.lists.push({ ...(row.value as State["lists"][number]), items: [] });
    else if (kind === "trackers")
      state.trackers.push({
        ...(row.value as State["trackers"][number]),
        entries: [],
      });
    else if (kind === "items")
      state.lists
        .find((l) => l.id === id)
        ?.items.push(row.value as State["lists"][number]["items"][number]);
    else if (kind === "entries")
      state.trackers
        .find((t) => t.id === id)
        ?.entries.push(
          row.value as State["trackers"][number]["entries"][number],
        );
    else if (kind === "planning") {
      if (
        child &&
        planningArrays.includes(id as (typeof planningArrays)[number])
      )
        (
          state.planning[id as (typeof planningArrays)[number]] as unknown[]
        ).push(row.value);
      else if (!child && id in state.planning)
        (state.planning as unknown as Record<string, unknown>)[id] = row.value;
      else throw Error("Unknown planning record.");
    } else throw Error("Unknown sync record.");
  }
  const sort = (items: { id: string }[], key: string) => {
    const order = (records[key]?.value ?? []) as string[];
    const ranks = new Map(order.map((id, i) => [id, i]));
    items.sort((a, b) => (ranks.get(a.id) ?? 1e9) - (ranks.get(b.id) ?? 1e9));
  };
  for (const key of [...arrays, "lists", "trackers"] as const)
    sort(state[key], `order/${key}`);
  for (const l of state.lists) sort(l.items, `order/items/${encode(l.id)}`);
  for (const t of state.trackers)
    sort(t.entries, `order/entries/${encode(t.id)}`);
  for (const key of planningArrays)
    sort(state.planning[key], `order/planning/${key}`);
  return parseWorkspace(state);
}
export function sameValue(a: unknown, b: unknown) {
  const canonical = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(canonical)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) => [k, canonical(v)]),
          )
        : value;
  return (
    JSON.stringify(canonical(a ?? null)) ===
    JSON.stringify(canonical(b ?? null))
  );
}
export function diffWorkspace(
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
  remote: Record<string, SyncRow>,
  id: () => string,
): SyncOperation[] {
  const operations: SyncOperation[] = [];
  for (const key of new Set([...Object.keys(previous), ...Object.keys(next)]))
    if (!sameValue(previous[key], next[key]))
      operations.push({
        id: id(),
        key,
        value: next[key] ?? null,
        expectedRevision: remote[key]?.revision ?? 0,
      });
  return operations;
}
