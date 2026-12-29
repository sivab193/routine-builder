import { useEffect, useState } from "react";
import { Text, View, Alert, AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { quietHours, type State } from "@routine/core";
import { NativeButton, NativeForm, native } from "./forms";
const key = "routine-rest-deadline",
  notification = "routine-workout-rest";
let chain = Promise.resolve();
export function cancelRest() {
  chain = chain
    .catch(() => {})
    .then(async () => {
      if(Platform.OS!=='web')await Notifications.cancelScheduledNotificationAsync(notification);
      await AsyncStorage.removeItem(key);
    });
  return chain;
}
export function startRest(seconds: number, state: State) {
  chain = chain
    .catch(() => {})
    .then(async () => {
      const until = Date.now() + Math.min(1800, Math.max(10, seconds)) * 1000;
      if(Platform.OS!=='web')await Notifications.cancelScheduledNotificationAsync(notification);
      await AsyncStorage.setItem(key, String(until));
      if(Platform.OS==='web')return;
      if ((await AsyncStorage.getItem("routine-rest-alerts")) !== "true")
        return;
      if (
        !(await Notifications.getPermissionsAsync()).granted ||
        quietHours(
          new Date(until),
          state.profile.timezone,
          state.profile.quietStart,
          state.profile.quietEnd,
        )
      )
        return;
      await Notifications.scheduleNotificationAsync({
        identifier: notification,
        content: {
          title: "Ready for your next set?",
          body: "Your rest timer is complete.",
          data: { deepLink: "/?screen=gym" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(until),
        },
      });
    });
  return chain;
}
export default function RestTimer({
  state,
  update,
  visible,
}: {
  state: State;
  update: (fn: (s: State) => State) => void;
  visible: boolean;
}) {
  const [seconds, setSeconds] = useState(0),
    [enabled, setEnabled] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    AsyncStorage.getItem("routine-rest-alerts").then((x) =>
      setEnabled(x === "true"),
    );
    const tick = () => {
      if (AppState.currentState === "active")
        void AsyncStorage.getItem(key)
          .then((raw) =>
            setSeconds(
              Math.max(0, Math.ceil((Number(raw) - Date.now()) / 1000)),
            ),
          )
          .catch(() => {});
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  if (!visible) return null;
  return (
    <View style={native.card}>
      <Text style={native.heading}>
        Rest · {Math.floor(seconds / 60)}:
        {String(seconds % 60).padStart(2, "0")}
      </Text>
      <Text style={native.muted}>
        The deadline survives backgrounding/restarts. Alerts are optional and
        respect quiet hours.
      </Text>
      <NativeButton
        text="Start rest"
        onPress={() =>
          void startRest(state.planning.restSeconds, state).catch((e) =>
            setError(e.message),
          )
        }
      />
      <NativeButton
        text="Cancel rest"
        onPress={() =>
          void cancelRest()
            .then(() => setSeconds(0))
            .catch((e) => setError(e.message))
        }
      />
      <NativeButton
        text={enabled ? "Disable rest alerts" : "Enable rest alerts"}
        onPress={async () => {
          try {
            const next = !enabled;
            if (
              next &&
              !(await Notifications.requestPermissionsAsync()).granted
            )
              throw Error("Notifications remain off. The timer still works.");
            await AsyncStorage.setItem("routine-rest-alerts", String(next));
            setEnabled(next);
            if (!next)
              await Notifications.cancelScheduledNotificationAsync(
                notification,
              );
            setError("");
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
      <NativeForm
        title="Your default rest"
        fields={[
          {
            key: "seconds",
            label: "Rest seconds",
            type: "number",
            value: String(state.planning.restSeconds),
          },
        ]}
        onSave={(v) => {
          const seconds = Number(v.seconds);
          if (!Number.isInteger(seconds) || seconds < 10 || seconds > 1800)
            throw Error("Use 10–1800 whole seconds.");
          update((s) => ({
            ...s,
            planning: { ...s.planning, restSeconds: seconds },
          }));
        }}
      />
      {!!error && <Text style={native.error}>{error}</Text>}
    </View>
  );
}
