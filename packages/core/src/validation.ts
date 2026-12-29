import { z } from "zod";
import { planningSchema } from "./planning";
const nonnegative = z.number().finite().nonnegative();
const module = z.enum([
  "gym",
  "meals",
  "groceries",
  "wardrobe",
  "events",
  "finance",
  "travel",
  "custom",
]);
const id = z.string().min(1).max(200),
  text = z.string().max(20000),
  date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const trackerSchema = z.object({
  id,
  name: text.min(1),
  icon: text,
  goal: nonnegative,
  fields: z
    .array(
      z.object({
        id,
        name: text.min(1),
        type: z.enum(["number", "text", "boolean"]),
        unit: text,
      }),
    )
    .min(1)
    .max(50),
  entries: z.array(
    z.object({ id, date, values: z.record(z.string(), z.string()) }),
  ),
});
export const blockSchema = z.object({
  id,
  title: text.min(1),
  module,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  required: z.boolean(),
  days: z.array(z.number().int().min(0).max(6)).min(1),
  target: nonnegative.optional(),
  templateId: text.optional(),
  strict: z.boolean().optional(),
  trackerId: id.optional(),
  fieldId: id.optional(),
});
const set = z.object({
  id,
  weight: nonnegative,
  reps: nonnegative,
  done: z.boolean(),
  warmup: z.boolean(),
  rpe: z.number().min(0).max(10).optional(),
});
const workout = z.object({
  templateId: id.optional(),
  id,
  name: text,
  date,
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().optional(),
  exercises: z.array(
    z.object({
      id,
      name: text,
      muscle: text,
      sets: z.array(set),
      note: text.optional(),
      superset: z.string().optional(),
      restSeconds: z.number().min(10).max(1800).optional(),
    }),
  ),
});
export const workspaceSchema = z.object({
  planning: planningSchema,
  version: z.literal(1),
  profile: z.object({
    name: text.min(1),
    timezone: z.string().refine((s) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: s });
        return true;
      } catch {
        return false;
      }
    }, "Invalid timezone"),
    boundary: z.number().int().min(0).max(6),
    units: z.enum(["kg", "lb"]),
    enabled: z.array(module),
    kcal: nonnegative.positive(),
    protein: nonnegative.positive(),
    water: nonnegative.positive(),
    quietStart: z.string(),
    quietEnd: z.string(),
  }),
  blocks: z.array(blockSchema),
  days: z.record(
    z.string(),
    z.object({
      date,
      blocks: z.array(
        blockSchema.extend({
          status: z.enum(["pending", "done", "skipped", "missed"]),
        }),
      ),
      rest: z.boolean(),
      frozen: z.boolean().optional(),
      repaired: z.boolean().optional(),
    }),
  ),
  workouts: z.array(workout),
  activeWorkout: workout.optional(),
  meals: z.array(
    z.object({
      id,
      date,
      name: text,
      type: text,
      kcal: nonnegative,
      protein: nonnegative,
      carbs: nonnegative,
      fat: nonnegative,
      photo: z.string().optional(),
    }),
  ),
  water: z.record(z.string(), nonnegative),
  lists: z.array(
    z.object({
      id,
      name: text,
      items: z.array(
        z.object({
          id,
          name: text,
          quantity: text,
          checked: z.boolean(),
          category: text,
        }),
      ),
      completedAt: date.optional(),
    }),
  ),
  wardrobe: z.array(
    z.object({
      id,
      name: text,
      category: text,
      color: text,
      wears: nonnegative,
      photo: z.string().optional(),
      season: z.string().optional(),
      lastWorn: date.optional(),
      cleanedAt: date.optional(),
      laundryAfter: z.number().int().min(1).optional(),
      laundry: z.boolean(),
    }),
  ),
  outfits: z.record(z.string(), z.array(id)),
  events: z.array(
    z.object({
      id,
      title: text,
      at: z.string().datetime(),
      timezone: text,
      category: text,
      recurrence: z.enum(["none", "yearly", "monthly", "weekly"]),
      visibility: z.enum(["private", "public"]),
      reminders: z.array(nonnegative),
    }),
  ),
  transactions: z.array(
    z.object({
      id,
      date,
      name: text,
      amount: nonnegative,
      currency: z.enum(["USD", "INR"]),
      kind: z.enum(["expense", "income", "saving"]),
      category: text,
    }),
  ),
  goals: z.array(
    z.object({
      id,
      name: text,
      target: nonnegative.positive(),
      current: nonnegative,
      currency: z.enum(["USD", "INR"]),
    }),
  ),
  trips: z.array(
    z.object({
      id,
      title: text,
      start: date,
      end: date,
      places: text,
      notes: text,
    }),
  ),
  vehicles: z.array(
    z.object({
      id,
      name: text,
      kind: z.enum(["car", "bike"]),
      odometer: nonnegative,
    }),
  ),
  drives: z.array(
    z.object({
      id,
      date,
      vehicleId: id,
      from: text,
      to: text,
      km: nonnegative,
      minutes: nonnegative,
      cost: nonnegative,
      currency: z.enum(["USD", "INR"]),
    }),
  ),
  checkins: z.array(
    z.object({
      id,
      at: z.string().datetime(),
      label: text,
      note: text,
      precision: z.enum(["area", "exact", "label"]),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
      expiresAt: z.string().datetime(),
      audience: z.array(id),
    }),
  ),
  circles: z.array(
    z.object({ id, name: text, description: text, members: z.array(id) }),
  ),
  grants: z.array(
    z.object({
      id,
      owner: id,
      circle: id,
      module,
      level: z.enum(["view", "nudge", "edit"]),
      detail: z.enum(["summary", "full"]),
      revoked: z.boolean().optional(),
      scopeId: id.optional(),
    }),
  ),
  freezeBank: z.number().int().min(0).max(3),
  repairs: z.array(z.string()),
  restDays: z.array(z.number().int().min(0).max(6)),
  trackers: z.array(trackerSchema).default([]),
  milestones: z.array(z.number()).default([]),
  freezeAwards: z.array(z.string()).default([]),
});
export type Workspace = z.infer<typeof workspaceSchema>;
export function parseWorkspace(value: unknown) {
  return workspaceSchema.parse(value);
}
