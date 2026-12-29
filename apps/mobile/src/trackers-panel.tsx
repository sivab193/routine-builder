import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
} from "react-native";
import * as Crypto from "expo-crypto";
import {
  trackerProgress,
  trackerEntryValues,
  type State,
  type Tracker,
} from "@routine/core";
import { TrackerEditor } from "./editors";
type Update = (fn: (s: State) => State) => void;
export default function TrackersPanel({
  state,
  today,
  update,
}: {
  state: State;
  today: string;
  update: Update;
}) {
  const [name, setName] = useState(""),
    [field, setField] = useState("Amount"),
    [unit, setUnit] = useState(""),
    [type, setType] = useState<"number" | "text" | "boolean">("number"),
    [goal, setGoal] = useState(""),
    [active, setActive] = useState(""),
    [values, setValues] = useState<Record<string, string>>({});
  const tracker = state.trackers.find((t) => t.id === active);
  function create() {
    if (!name.trim() || !field.trim()) return;
    if (!Number.isFinite(Number(goal)) || Number(goal) < 0)
      return Alert.alert("Check your goal", "Use a non-negative number.");
    const id = Crypto.randomUUID();
    const entry: Tracker = {
      id,
      name: name.trim(),
      icon: "activity",
      goal: Number(goal) || 0,
      fields: [{ id: Crypto.randomUUID(), name: field.trim(), unit, type }],
      entries: [],
    };
    update((s) => ({ ...s, trackers: [...s.trackers, entry] }));
    setName("");
    setActive(id);
  }
  return (
    <View>
      <Text style={styles.title}>Your personal trackers</Text>
      <Text style={styles.note}>
        Sleep, mood, medication, books, chores. Keep track without AI.
      </Text>
      <TrackerEditor state={state} update={update} today={today} />
      {state.trackers.map((t) => (
        <View style={styles.card} key={t.id}>
          <Text style={styles.title}>{t.name}</Text>
          <Text style={styles.note}>
            {trackerProgress(t, today)} {t.fields[0]?.unit}
            {t.goal ? ` / ${t.goal} daily goal` : ""} · {t.entries.length}{" "}
            entries
          </Text>
          <Button
            text={active === t.id ? "Close entry" : "Log a little check-in"}
            onPress={() => {
              setActive(active === t.id ? "" : t.id);
              setValues({});
            }}
          />
          {active === t.id && (
            <>
              {t.fields.map((f) => (
                <View key={f.id}>
                  <Text style={styles.label}>
                    {f.name}
                    {f.unit ? ` (${f.unit})` : ""}
                  </Text>
                  {f.type === "boolean" ? (
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      {["Yes", "No"].map((v) => (
                        <Button
                          key={v}
                          text={(values[f.id] === v ? "✓ " : "") + v}
                          onPress={() => setValues({ ...values, [f.id]: v })}
                        />
                      ))}
                    </View>
                  ) : (
                    <TextInput
                      accessibilityLabel={f.name}
                      style={styles.input}
                      value={values[f.id] ?? ""}
                      onChangeText={(v) => setValues({ ...values, [f.id]: v })}
                      keyboardType={
                        f.type === "number" ? "decimal-pad" : "default"
                      }
                    />
                  )}
                </View>
              ))}
              <Button
                text="Save entry"
                onPress={() => {
                  let validated: Record<string, string>;
                  try {
                    validated = trackerEntryValues(t, values);
                  } catch (e) {
                    return Alert.alert(
                      "Check your entry",
                      (e as Error).message,
                    );
                  }
                  if (!t.fields.every((f) => values[f.id]?.trim()))
                    return Alert.alert(
                      "One small thing",
                      "Fill each field first.",
                    );
                  update((s) => {
                    s.trackers
                      .find((x) => x.id === t.id)!
                      .entries.unshift({
                        id: Crypto.randomUUID(),
                        date: today,
                        values: validated,
                      });
                    return s;
                  });
                  setActive("");
                  setValues({});
                }}
              />
            </>
          )}
          {t.entries.slice(0, 5).map((e) => (
            <Text key={e.id} style={styles.note}>
              {e.date} ·{" "}
              {t.fields
                .map((f) => (e.values[f.id] ?? "—") + " " + f.unit)
                .join(" · ")}
            </Text>
          ))}
        </View>
      ))}
      <View style={styles.card}>
        <Text style={styles.title}>Make a little room for something</Text>
        <TextInput
          accessibilityLabel="Tracker name"
          placeholder="Tracker name"
          placeholderTextColor="#778a67"
          style={styles.input}
          value={name}
          onChangeText={setName}
        />
        <TextInput
          accessibilityLabel="Field name"
          placeholder="What to measure"
          placeholderTextColor="#778a67"
          style={styles.input}
          value={field}
          onChangeText={setField}
        />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["number", "text", "boolean"] as const).map((v) => (
            <Button
              key={v}
              text={(type === v ? "✓ " : "") + v}
              onPress={() => setType(v)}
            />
          ))}
        </View>
        <TextInput
          accessibilityLabel="Unit"
          placeholder="Unit (hrs, pages, steps…)"
          placeholderTextColor="#778a67"
          style={styles.input}
          value={unit}
          onChangeText={setUnit}
        />
        <TextInput
          accessibilityLabel="Daily goal"
          placeholder="Daily goal · optional"
          placeholderTextColor="#778a67"
          style={styles.input}
          value={goal}
          onChangeText={setGoal}
          keyboardType="decimal-pad"
        />
        <Button text="Create tracker" onPress={create} />
      </View>
    </View>
  );
}
function Button({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable style={styles.button} onPress={onPress}>
      <Text style={{ color: "#c5dfa9", fontSize: 11 }}>{text}</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  card: {
    backgroundColor: "#1b2116",
    borderWidth: 1,
    borderColor: "#34422a",
    borderRadius: 12,
    padding: 18,
    marginVertical: 12,
  },
  title: { fontSize: 17, color: "#e2ecd7", marginVertical: 10 },
  note: { color: "#91a180", fontSize: 11, lineHeight: 21, marginVertical: 8 },
  label: { fontSize: 11, color: "#a5b795", marginTop: 16 },
  input: {
    borderWidth: 1,
    borderColor: "#435536",
    color: "#e4eed9",
    borderRadius: 6,
    padding: 13,
    marginTop: 10,
    fontSize: 12,
  },
  button: {
    borderWidth: 1,
    borderColor: "#475f35",
    backgroundColor: "#2a3820",
    borderRadius: 6,
    padding: 12,
    marginTop: 12,
  },
});
