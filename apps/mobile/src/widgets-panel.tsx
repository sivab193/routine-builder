import { useEffect, useRef, useState } from "react";
import { View, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { type State, type WidgetPreferences } from "@routine/core";
import {
  timeline,
  widgetStorageKey,
  defaultWidgetPreferences,
} from "./widgets/model";
import { updateWidgets } from "./widgets/bridge";
import { NativeButton, NativeForm, native } from "./forms";
export default function WidgetsPanel({
  state,
  visible,
  ready,
}: {
  state: State;
  visible: boolean;
  ready: boolean;
}) {
  const [prefs, setPrefs] = useState<WidgetPreferences>(
      defaultWidgetPreferences,
    ),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState("");
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    AsyncStorage.getItem("routine-widget-preferences")
      .then((raw) => {
        if (raw) {
          const p = JSON.parse(raw);
          setPrefs({
            enabled: p.enabled === true,
            showTitles: p.showTitles === true,
            eventId: typeof p.eventId === "string" ? p.eventId : "",
          });
        }
      })
      .catch(() => setError("Widget preferences could not be loaded."))
      .finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    if (!loaded || !ready) return;
    const timer = setTimeout(
      () => {
        const entries = timeline(state, prefs);
        writes.current = writes.current
          .then(async () => {
            await AsyncStorage.setItem(
              "routine-widget-preferences",
              JSON.stringify(prefs),
            );
            await AsyncStorage.setItem(
              widgetStorageKey,
              JSON.stringify(entries),
            );
            await updateWidgets(entries);
            setError("");
          })
          .catch((e) => setError("Could not update widgets: " + e.message));
      },
      prefs.enabled ? 250 : 0,
    );
    return () => clearTimeout(timer);
  }, [state, prefs, loaded, ready]);
  if (!visible) return null;
  return (
    <View style={native.card}>
      <Text style={native.heading}>Home-screen widgets</Text>
      <Text style={native.muted}>
        Today progress + streak and your chosen countdown. Disabled by default.
        Enabling copies a small local summary to the OS widget; never finances,
        location, photos or circle data. Titles are a separate choice.
      </Text>
      <NativeButton
        text={
          prefs.enabled
            ? "Disable widget details"
            : "Enable private widget summary"
        }
        onPress={() => setPrefs((p) => ({ ...p, enabled: !p.enabled }))}
      />
      <NativeButton
        text={
          prefs.showTitles
            ? "Hide routine/event titles"
            : "Show routine/event titles on home screen"
        }
        onPress={() => setPrefs((p) => ({ ...p, showTitles: !p.showTitles }))}
      />
      <NativeForm
        key={state.events.map((e) => e.id).join(",")}
        title="Widget countdown"
        fields={[
          {
            key: "event",
            label: "Chosen event",
            options: ["None", ...state.events.map((e) => e.title)],
          },
        ]}
        onSave={(v) =>
          setPrefs((p) => ({
            ...p,
            eventId: state.events.find((e) => e.title === v.event)?.id ?? "",
          }))
        }
      />
      <Text style={native.muted}>
        Long-press your home screen → Widgets → Routine Builder. Native
        development/release build required; Expo Go cannot host these widgets.
        Updates follow app changes; OS refresh timing varies. Open the app after
        a day away to refresh the timeline.
      </Text>
      {!!error && <Text style={native.error}>{error}</Text>}
    </View>
  );
}
