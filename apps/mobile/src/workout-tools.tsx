import { View, Text } from "react-native";
import { progression, type State } from "@routine/core";
import { NativeForm, NativeButton, native } from "./forms";
export default function WorkoutTools({
  state,
  update,
}: {
  state: State;
  update: (fn: (s: State) => State) => void;
}) {
  const w = state.activeWorkout;
  if (!w) return null;
  return (
    <View style={native.card}>
      <Text style={native.heading}>Session details & effort</Text>
      <NativeForm
        key={w.id}
        title="Session name"
        fields={[{ key: "name", label: "Workout name", value: w.name }]}
        onSave={(v) =>
          update((s) => {
            s.activeWorkout!.name = v.name;
            return s;
          })
        }
      />
      {w.exercises.map((e) => (
        <View key={e.id}>
          <NativeForm
            title={e.name + " details"}
            fields={[
              {
                key: "note",
                label: "Exercise note",
                value: e.note ?? "",
                optional: true,
              },
              {
                key: "superset",
                label: "Superset group (A, B…)",
                value: e.superset ?? "",
                optional: true,
              },
              {
                key: "rest",
                label: "Exercise rest seconds",
                type: "number",
                value: String(e.restSeconds ?? state.planning.restSeconds),
              },
            ]}
            onSave={(v) => {
              if (
                !Number.isInteger(Number(v.rest)) ||
                Number(v.rest) < 10 ||
                Number(v.rest) > 1800
              )
                throw Error("Use 10–1800 seconds.");
              update((s) => {
                Object.assign(
                  s.activeWorkout!.exercises.find((x) => x.id === e.id)!,
                  {
                    note: v.note,
                    superset: v.superset,
                    restSeconds: Number(v.rest),
                  },
                );
                return s;
              });
            }}
          />
          {e.sets.map((set, i) => (
            <View key={set.id}>
              <NativeForm
                title={`Set ${i + 1} effort`}
                fields={[
                  {
                    key: "rpe",
                    label: "RPE (1–10, optional)",
                    type: "number",
                    value: set.rpe ? String(set.rpe) : "",
                    optional: true,
                  },
                  {
                    key: "warmup",
                    label: "Warm-up set",
                    options: ["No", "Yes"],
                    value: set.warmup ? "Yes" : "No",
                  },
                ]}
                onSave={(v) => {
                  if (v.rpe && (Number(v.rpe) < 1 || Number(v.rpe) > 10))
                    throw Error("RPE is 1–10.");
                  update((s) => {
                    Object.assign(
                      s
                        .activeWorkout!.exercises.find((x) => x.id === e.id)!
                        .sets.find((x) => x.id === set.id)!,
                      {
                        rpe: v.rpe ? Number(v.rpe) : undefined,
                        warmup: v.warmup === "Yes",
                      },
                    );
                    return s;
                  });
                }}
              />
              <NativeButton
                text={`Remove set ${i + 1}`}
                onPress={() =>
                  update((s) => {
                    const x = s.activeWorkout!.exercises.find(
                      (x) => x.id === e.id,
                    )!;
                    x.sets = x.sets.filter((x) => x.id !== set.id);
                    return s;
                  })
                }
              />
            </View>
          ))}
          <Text style={native.muted}>
            {progression(e, state.workouts)
              ? `Progression suggestion: ${progression(e, state.workouts)} ${state.profile.units}`
              : "Build steady, repeatable sets before adding weight."}
          </Text>
        </View>
      ))}
    </View>
  );
}
