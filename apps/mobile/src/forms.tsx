import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
} from "react-native";
export interface Field {
  key: string;
  label: string;
  type?: "number" | "text" | "date" | "time";
  options?: string[];
  value?: string;
  optional?: boolean;
}
export function NativeForm({
  title,
  fields,
  onSave,
  submit = "Save",
}: {
  title: string;
  fields: Field[];
  onSave: (values: Record<string, string>) => void | Promise<void>;
  submit?: string;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((f) => [f.key, f.value ?? f.options?.[0] ?? ""]),
    ),
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <View style={native.card} testID={'form-'+title}>
      <Text style={native.heading} accessibilityRole="header">{title}</Text>
      {fields.map((f) => (
        <View key={f.key} style={{ marginTop: 14 }}>
          <Text style={native.label}>{f.label}</Text>
          {f.options ? (
            <View style={native.wrap}>
              {f.options.map((option) => (
                <NativeButton
                  key={option}
                  text={(values[f.key] === option ? "✓ " : "") + option}
                  onPress={() => setValues({ ...values, [f.key]: option })}
                />
              ))}
            </View>
          ) : (
            <TextInput
              accessibilityLabel={f.label}
              style={native.input}
              value={values[f.key] ?? ""}
              onChangeText={(v) => setValues({ ...values, [f.key]: v })}
              keyboardType={f.type === "number" ? "decimal-pad" : "default"}
              autoCapitalize="none"
              placeholder={
                f.type === "date"
                  ? "YYYY-MM-DD"
                  : f.type === "time"
                    ? "HH:MM"
                    : ""
              }
              placeholderTextColor="#7e906d"
            />
          )}
        </View>
      ))}
      <NativeButton
        primary
        disabled={busy}
        text={busy ? "Saving…" : submit}
        onPress={async () => {
          if (busy) return;
          setBusy(true);
          try {
            for (const f of fields) {
              const v = values[f.key]?.trim();
              if (!f.optional && !v) throw Error("Fill " + f.label + ".");
              if (
                v &&
                f.type === "number" &&
                (!Number.isFinite(Number(v)) || Number(v) < 0)
              )
                throw Error("Use a non-negative number for " + f.label + ".");
              if (
                v &&
                f.type === "date" &&
                (!/^\d{4}-\d{2}-\d{2}$/.test(v) ||
                  !Number.isFinite(Date.parse(v + "T12:00Z")) ||
                  new Date(v + "T12:00Z").toISOString().slice(0, 10) !== v)
              )
                throw Error("Use YYYY-MM-DD for " + f.label + ".");
              if (
                v &&
                f.type === "time" &&
                !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)
              )
                throw Error("Use HH:MM for " + f.label + ".");
            }
            await onSave(values);
            setError("");
            Alert.alert("Saved", "A little more clarity.");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={native.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
export function NativeButton({
  text,
  onPress,
  primary = false,
  disabled = false,
}: {
  text: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={[native.button, primary && { backgroundColor: "#c4ed91" }]}
      onPress={onPress}
    >
      <Text style={{ color: primary ? "#26341c" : "#c5dda9", fontSize: 12 }}>
        {text}
      </Text>
    </Pressable>
  );
}
export const native = StyleSheet.create({
  card: {
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#35422c",
    backgroundColor: "#1b2116",
    marginVertical: 12,
  },
  heading: { fontSize: 18, color: "#e4eedb", marginBottom: 10 },
  label: { fontSize: 11, color: "#9eb48b", marginBottom: 8 },
  text: { fontSize: 12, color: "#d4dfca", lineHeight: 22 },
  muted: { fontSize: 10, color: "#8c9e7b", lineHeight: 19 },
  input: {
    borderWidth: 1,
    borderColor: "#455937",
    padding: 12,
    borderRadius: 6,
    color: "#e1ecd5",
    fontSize: 12,
  },
  button: {
    padding: 12,
    borderWidth: 1,
    borderColor: "#4b623a",
    borderRadius: 7,
    backgroundColor: "#293720",
    marginTop: 10,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  error: { fontSize: 11, color: "#efb58a", marginTop: 14 },
  row: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: "#303e27",
    gap: 7,
  },
});
