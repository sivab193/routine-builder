import { useState } from "react";
import { View, Text, Alert, Image } from "react-native";
import {
  uid,
  editRoutine,
  editTrackerField,
  trackerProgress,
  trackerCSV,
  shiftDate,
  moduleStreak,
  convertWorkoutUnits,
  modules,
  progression,
  prBoard,
  weeklyVolume,
  starterTemplates,
  type State,
  type Tracker,
  type Module,
} from "@routine/core";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { NativeForm, NativeButton, native } from "./forms";
import PhotoButton from "./photo-button";
type Props = {
  state: State;
  update: (fn: (s: State) => State) => void;
  today: string;
};
export function RoutineEditor({ state, update }: Props) {
  const [selected, setSelected] = useState("");
  const block = state.blocks.find((b) => b.id === selected);
  return (
    <View style={native.card}>
      <Text style={native.heading}>Edit your repeating routine</Text>
      <Text style={native.muted}>
        Changes apply to future days; today's snapshot stays intact.
      </Text>
      {state.blocks.map((b) => (
        <NativeButton
          key={b.id}
          text={b.title}
          onPress={() => setSelected(b.id)}
        />
      ))}
      {block && (
        <NativeForm
          key={block.id}
          title={"Edit " + block.title}
          fields={[
            { key: "title", label: "Title", value: block.title },
            { key: "time", label: "Time", type: "time", value: block.time },
            {
              key: "days",
              label: "Weekdays (0=Sun…6=Sat)",
              value: block.days.join(","),
            },
            {
              key: "required",
              label: "Required",
              options: ["Yes", "No"],
              value: block.required ? "Yes" : "No",
            },
            {
              key: "target",
              label: "Target",
              type: "number",
              value: String(block.target ?? 1),
            },
            {
              key: "strict",
              label: "Require chosen workout template",
              options: ["Yes", "No"],
              value: block.strict ? "Yes" : "No",
            },
            {
              key: "template",
              label: "Workout template",
              options: [
                "Any",
                ...starterTemplates.map((t) => t.name),
                ...state.planning.templates.map((t) => t.name),
              ],
              value:
                [...starterTemplates, ...state.planning.templates].find(
                  (t) => t.id === block.templateId,
                )?.name ?? "Any",
            },
          ]}
          onSave={(v) => {
            if (v.strict === "Yes" && v.template === "Any")
              throw Error("Choose a workout template for a strict block.");
            const next = editRoutine(state, block.id, {
              title: v.title,
              time: v.time,
              days: v.days.split(",").map(Number),
              required: v.required === "Yes",
              target: Number(v.target),
              strict: v.strict === "Yes",
              templateId: [
                ...starterTemplates,
                ...state.planning.templates,
              ].find((t) => t.name === v.template)?.id,
            });
            update(() => next);
            setSelected("");
          }}
        />
      )}
    </View>
  );
}
export function TrackerEditor({ state, update, today }: Props) {
  const [selected, setSelected] = useState("");
  const t = state.trackers.find((t) => t.id === selected);
  return (
    <View style={native.card}>
      <Text style={native.heading}>Tracker fields, history & export</Text>
      {state.trackers.map((t) => (
        <NativeButton
          key={t.id}
          text={t.name}
          onPress={() => setSelected(t.id)}
        />
      ))}
      {t && (
        <>
          <NativeForm
            key={t.id}
            title={"Edit " + t.name}
            fields={[
              { key: "name", label: "Tracker name", value: t.name },
              {
                key: "goal",
                label: "Daily goal",
                type: "number",
                value: String(t.goal),
              },
            ]}
            onSave={(v) =>
              update((s) => {
                const x = s.trackers.find((x) => x.id === t.id)!;
                x.name = v.name;
                x.goal = Number(v.goal);
                return s;
              })
            }
          />
          {t.fields.map((f) => (
            <NativeForm
              key={f.id}
              title={"Field: " + f.name}
              fields={[
                { key: "name", label: "Field name", value: f.name },
                { key: "unit", label: "Unit", value: f.unit, optional: true },
                {
                  key: "type",
                  label: "Field type",
                  options: ["number", "text", "boolean"],
                  value: f.type,
                },
              ]}
              onSave={(v) => {
                if (v.unit !== f.unit && t.entries.length)
                  throw Error(
                    "Keep the historical unit; add a new field for a different unit.",
                  );
                const next = editTrackerField(t, f.id, {
                  name: v.name,
                  unit: v.unit,
                  type: v.type as "number",
                });
                update((s) => ({
                  ...s,
                  trackers: s.trackers.map((x) => (x.id === t.id ? next : x)),
                }));
              }}
            />
          ))}
          <NativeForm
            title="Add a stable field"
            fields={[
              { key: "name", label: "New field name" },
              {
                key: "type",
                label: "New field type",
                options: ["number", "text", "boolean"],
              },
              { key: "unit", label: "New field unit", optional: true },
            ]}
            onSave={(v) =>
              update((s) => {
                s.trackers
                  .find((x) => x.id === t.id)!
                  .fields.push({
                    id: uid(),
                    name: v.name,
                    type: v.type as "number",
                    unit: v.unit,
                  });
                return s;
              })
            }
          />
          <NativeForm
            title="Connect this tracker to your routine"
            fields={[
              {
                key: "field",
                label: "Measured field",
                options: t.fields.map((f) => f.name),
              },
              { key: "title", label: "Routine title", value: t.name },
              {
                key: "time",
                label: "Routine time",
                type: "time",
                value: "20:00",
              },
              {
                key: "target",
                label: "Completion target",
                type: "number",
                value: String(t.goal || 1),
              },
            ]}
            onSave={(v) => {
              if (Number(v.target) <= 0) throw Error("Set a positive target.");
              update((s) => {
                s.blocks.push({
                  id: uid(),
                  title: v.title,
                  module: "custom",
                  time: v.time,
                  days: [0, 1, 2, 3, 4, 5, 6],
                  required: false,
                  target: Number(v.target),
                  trackerId: t.id,
                  fieldId: t.fields.find((f) => f.name === v.field)!.id,
                });
                return s;
              });
            }}
          />
          <Text style={native.heading}>Last 14 days</Text>
          {Array.from({ length: 14 }, (_, i) => shiftDate(today, i - 13)).map(
            (date) => {
              const value = trackerProgress(t, date);
              return (
                <View key={date} style={{ marginVertical: 3 }}>
                  <Text style={native.muted}>
                    {date}: {value} {t.fields[0]?.unit}
                  </Text>
                  <View
                    style={{
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: "#a4cb79",
                      width: `${Math.min(100, Math.max(1, (value / Math.max(1, t.goal)) * 100))}%`,
                    }}
                  />
                </View>
              );
            },
          )}
          <NativeButton
            text="Export tracker CSV"
            onPress={async () => {
              try {
                const file = new File(Paths.cache, "tracker-" + t.id + ".csv");
                file.write(trackerCSV(t));
                await Sharing.shareAsync(file.uri, {
                  mimeType: "text/csv",
                  dialogTitle: "Export " + t.name,
                });
              } catch (e) {
                Alert.alert("Export unavailable", (e as Error).message);
              }
            }}
          />
          {t.entries.slice(0, 30).map((e) => (
            <View key={e.id}>
              <Text style={native.text}>
                {e.date} ·{" "}
                {t.fields
                  .map((f) => f.name + ": " + (e.values[f.id] ?? "—"))
                  .join(" · ")}
              </Text>
              <NativeButton
                text="Delete this entry"
                onPress={() =>
                  Alert.alert(
                    "Delete entry?",
                    "This removes only this dated log.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Delete",
                        style: "destructive",
                        onPress: () =>
                          update((s) => {
                            const x = s.trackers.find((x) => x.id === t.id)!;
                            x.entries = x.entries.filter((x) => x.id !== e.id);
                            return s;
                          }),
                      },
                    ],
                  )
                }
              />
            </View>
          ))}
        </>
      )}
    </View>
  );
}
export function MealPhotos({ state, update, today }: Props) {
  return (
    <View style={native.card}>
      <Text style={native.heading}>Today's meal photos</Text>
      <NativeForm
        title="Log a detailed meal"
        fields={[
          { key: "name", label: "Meal name" },
          {
            key: "type",
            label: "Meal category",
            options: ["Breakfast", "Lunch", "Dinner", "Snack"],
          },
          ...["kcal", "protein", "carbs", "fat"].map((key) => ({
            key,
            label: key === "kcal" ? "Calories" : key + " grams",
            type: "number" as const,
            value: "0",
          })),
        ]}
        onSave={(v) =>
          update((s) => ({
            ...s,
            meals: [
              ...s.meals,
              {
                id: uid(),
                date: today,
                name: v.name,
                type: v.type,
                kcal: Number(v.kcal),
                protein: Number(v.protein),
                carbs: Number(v.carbs),
                fat: Number(v.fat),
              },
            ],
          }))
        }
      />
      {state.meals
        .filter((m) => m.date === today)
        .map((m) => (
          <View key={m.id}>
            <Text style={native.text}>{m.name}</Text>
            {m.photo && (
              <Image
                source={{ uri: m.photo }}
                style={{ width: 140, height: 140, borderRadius: 12 }}
              />
            )}
            <PhotoButton
              onPhoto={(photo) =>
                update((s) => {
                  s.meals.find((x) => x.id === m.id)!.photo = photo;
                  return s;
                })
              }
            />
            {m.photo && (
              <NativeButton
                text="Remove meal photo"
                onPress={() =>
                  update((s) => {
                    delete s.meals.find((x) => x.id === m.id)!.photo;
                    return s;
                  })
                }
              />
            )}
          </View>
        ))}
    </View>
  );
}
export function TrainingEditor({ state, update, today }: Props) {
  const [selected, setSelected] = useState("");
  const t = state.planning.templates.find((t) => t.id === selected);
  const volume = weeklyVolume(state.workouts, today);
  return (
    <View style={native.card}>
      <Text style={native.heading}>Edit training prescriptions</Text>
      <NativeForm
        title="Create a training template"
        fields={[{ key: "name", label: "Template name" }]}
        onSave={(v) => {
          const id = uid();
          update((s) => ({
            ...s,
            planning: {
              ...s.planning,
              templates: [
                ...s.planning.templates,
                { id, name: v.name, exercises: [] },
              ],
            },
          }));
          setSelected(id);
        }}
      />
      {starterTemplates.map((p) => (
        <NativeButton
          key={p.id}
          text={"Customize " + p.name}
          onPress={() => {
            const id = uid();
            update((s) => ({
              ...s,
              planning: {
                ...s.planning,
                templates: [
                  ...s.planning.templates,
                  {
                    ...p,
                    id,
                    name: p.name + " custom",
                    exercises: p.exercises.map((e) => ({ ...e, id: uid() })),
                  },
                ],
              },
            }));
            setSelected(id);
          }}
        />
      ))}
      {state.planning.templates.map((x) => (
        <NativeButton
          key={x.id}
          text={x.name}
          onPress={() => setSelected(x.id)}
        />
      ))}
      {t && (
        <>
          <NativeForm
            title={"Add prescription to " + t.name}
            fields={[
              { key: "name", label: "Exercise name" },
              { key: "muscle", label: "Muscle group" },
              { key: "sets", label: "Sets", type: "number", value: "3" },
              { key: "reps", label: "Reps", type: "number", value: "8" },
              {
                key: "weight",
                label: "Weight " + state.profile.units,
                type: "number",
                value: "0",
              },
              {
                key: "rest",
                label: "Rest seconds",
                type: "number",
                value: String(state.planning.restSeconds),
              },
            ]}
            onSave={(v) => {
              if (
                !Number.isInteger(Number(v.sets)) ||
                Number(v.sets) < 1 ||
                Number(v.sets) > 20 ||
                !Number.isInteger(Number(v.reps)) ||
                Number(v.reps) < 1 ||
                !Number.isInteger(Number(v.rest)) ||
                Number(v.rest) < 10 ||
                Number(v.rest) > 1800
              )
                throw Error(
                  "Use 1–20 sets, positive reps and 10–1800 rest seconds.",
                );
              update((s) => {
                s.planning.templates
                  .find((x) => x.id === t.id)!
                  .exercises.push({
                    id: uid(),
                    name: v.name,
                    muscle: v.muscle,
                    sets: Number(v.sets),
                    reps: Number(v.reps),
                    weight: Number(v.weight),
                    restSeconds: Number(v.rest),
                  });
                return s;
              });
            }}
          />
          {t.exercises.map((e) => (
            <NativeForm
              key={e.id}
              title={e.name}
              fields={[
                {
                  key: "sets",
                  label: "Prescribed sets",
                  type: "number",
                  value: String(e.sets),
                },
                {
                  key: "reps",
                  label: "Prescribed reps",
                  type: "number",
                  value: String(e.reps),
                },
                {
                  key: "weight",
                  label: "Prescribed weight",
                  type: "number",
                  value: String(e.weight),
                },
                {
                  key: "rest",
                  label: "Prescribed rest seconds",
                  type: "number",
                  value: String(e.restSeconds),
                },
              ]}
              onSave={(v) => {
                if (
                  !Number.isInteger(Number(v.sets)) ||
                  Number(v.sets) < 1 ||
                  Number(v.sets) > 20 ||
                  !Number.isInteger(Number(v.reps)) ||
                  Number(v.reps) < 1 ||
                  !Number.isInteger(Number(v.rest)) ||
                  Number(v.rest) < 10 ||
                  Number(v.rest) > 1800
                )
                  throw Error("Check sets, reps and rest bounds.");
                update((s) => {
                  Object.assign(
                    s.planning.templates
                      .find((x) => x.id === t.id)!
                      .exercises.find((x) => x.id === e.id)!,
                    {
                      sets: Number(v.sets),
                      reps: Number(v.reps),
                      weight: Number(v.weight),
                      restSeconds: Number(v.rest),
                    },
                  );
                  return s;
                });
              }}
            />
          ))}
        </>
      )}
      <Text style={native.heading}>Weekly muscle volume</Text>
      {Object.entries(volume).map(([muscle, amount]) => (
        <Text key={muscle} style={native.text}>
          {muscle}: {String(amount)}
        </Text>
      ))}
      {prBoard(state.workouts)
        .slice(0, 12)
        .map((p) => (
          <Text key={p.name} style={native.text}>
            {p.name}: {p.weight} {state.profile.units} · estimated 1RM{" "}
            {p.oneRM.toFixed(1)}
          </Text>
        ))}
    </View>
  );
}
export function ModuleStreaks({ state, today }: Props) {
  const [pair, setPair] = useState<Module[]>(["gym", "meals"]);
  return (
    <View style={native.card}>
      <Text style={native.heading}>Your module rhythms</Text>
      {state.profile.enabled.map((m) => (
        <Text style={native.text} key={m}>
          {m}: {moduleStreak(state, today, [m])} scheduled days
        </Text>
      ))}
      <Text style={native.heading}>A pair you choose</Text>
      {state.profile.enabled.map((m) => (
        <NativeButton
          key={m}
          text={(pair.includes(m) ? "✓ " : "") + m}
          onPress={() =>
            setPair((p) =>
              p.includes(m) ? p.filter((x) => x !== m) : [...p.slice(-1), m],
            )
          }
        />
      ))}
      <Text style={native.text}>
        {pair.length === 2
          ? `${pair.join(" + ")}: ${moduleStreak(state, today, pair)} paired days`
          : "Choose two modules."}
      </Text>
      <Text style={native.muted}>
        Only scheduled snapshots count. Rest or unscheduled days are neutral;
        pending today gives you the rest of the day.
      </Text>
    </View>
  );
}
