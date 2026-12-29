import { View, Text } from "react-native";
import {
  modules,
  uid,
  generateDay,
  convertWorkoutUnits,
  type State,
  type Module,
} from "@routine/core";
import { NativeForm, NativeButton, native } from "./forms";
export default function SettingsTools({
  state,
  update,
  today,
}: {
  state: State;
  update: (fn: (s: State) => State) => void;
  today: string;
}) {
  return (
    <View style={native.card}>
      <Text style={native.heading}>Modules & units</Text>
      <Text style={native.muted}>
        Disabled modules stop automatic routine completion checks. Historical
        records remain available.
      </Text>
      <View style={native.wrap}>
        {modules.map((m) => (
          <NativeButton
            key={m}
            text={(state.profile.enabled.includes(m) ? "✓ " : "") + m}
            onPress={() =>
              update((s) => ({
                ...s,
                profile: {
                  ...s.profile,
                  enabled: s.profile.enabled.includes(m)
                    ? s.profile.enabled.filter((x) => x !== m)
                    : [...s.profile.enabled, m],
                },
              }))
            }
          />
        ))}
      </View>
      <NativeButton
        text={
          "Convert workout history to " +
          (state.profile.units === "kg" ? "lb" : "kg")
        }
        onPress={() =>
          update((s) =>
            convertWorkoutUnits(s, s.profile.units === "kg" ? "lb" : "kg"),
          )
        }
      />
      <NativeForm
        title="Just for today"
        fields={[
          { key: "title", label: "One-off title" },
          { key: "module", label: "One-off module", options: modules },
          { key: "time", label: "One-off time", type: "time", value: "18:00" },
          { key: "required", label: "Required today", options: ["No", "Yes"] },
        ]}
        onSave={(v) =>
          update((s) => {
            const day =
              s.days[today] ??
              (s.days[today] = generateDay(today, s.blocks, s.restDays));
            day.blocks.push({
              id: uid(),
              title: v.title,
              module: v.module as Module,
              time: v.time,
              days: [],
              required: v.required === "Yes",
              status: "pending",
            });
            return s;
          })
        }
      />
    </View>
  );
}
