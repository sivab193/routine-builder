import { useEffect, useRef, useState } from "react";
import { View, Text, Platform, Alert } from "react-native";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { planReminders, type State } from "@routine/core";
import { backend } from "./cloud";
import { NativeButton, native } from "./forms";
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
export default function NativeReminders({
  state,
  update,
  visible,
}: {
  state: State;
  update: (fn: (s: State) => State) => void;
  visible: boolean;
}) {
  const [status, setStatus] = useState(""),
    latest = useRef(state);
  latest.current = state;
  const fingerprint = JSON.stringify([
    state.blocks,
    state.events,
    state.days,
    state.planning.pantry,
    state.planning.recurring,
    state.planning.notificationPrefs,
    state.profile.timezone,
    state.profile.quietStart,
    state.profile.quietEnd,
  ]);
  async function schedule() {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;
    const s = latest.current,
      reminders = planReminders(
        s,
        new Date(),
        new Date(Date.now() + 7 * 86400000),
      )
        .filter((r) => r.channel === "local")
        .slice(0, 60);
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of pending.filter(
      (i) =>
        i.identifier.startsWith("routine:") ||
        i.identifier.startsWith("event:") ||
        i.identifier.startsWith("streak:") ||
        i.identifier.startsWith("groceries:"),
    ))
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    for (const r of reminders)
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: {
          title: r.title,
          body: r.body,
          data: { deepLink: r.deepLink },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(r.at),
        },
      });
    setStatus(
      `${reminders.length} local alerts scheduled; quiet hours respected.`,
    );
  }
  useEffect(() => {
    const timer = setTimeout(
      () => void schedule().catch((e) => setStatus(e.message)),
      1500,
    );
    return () => clearTimeout(timer);
  }, [fingerprint]);
  async function allow() {
    if (Platform.OS === "android")
      await Notifications.setNotificationChannelAsync("default", {
        name: "Routine reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return setStatus("Notifications remain off.");
    await schedule();
  }
  async function push() {
    try {
      if (!backend) throw Error("Configure Supabase first.");
      const {
        data: { user },
      } = await backend.auth.getUser();
      if (!user) throw Error("Sign in first.");
      const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
      if (!projectId)
        throw Error("Set the EAS project ID before registering mobile push.");
      await allow();
      if (!(await Notifications.getPermissionsAsync()).granted) return;
      const result = await Notifications.getExpoPushTokenAsync({ projectId });
      const saved = await backend
        .from("push_devices")
        .upsert(
          { owner_id: user.id, expo_token: result.data },
          { onConflict: "expo_token" },
        );
      if (saved.error) throw saved.error;
      await AsyncStorage.setItem("routine-push-token", result.data);
      setStatus("Mobile push device registered.");
    } catch (e) {
      setStatus((e as Error).message);
    }
  }
  if (!visible) return null;
  return (
    <View style={native.card}>
      <Text style={native.heading}>Reminders with manners</Text>
      <Text style={native.muted}>
        Local alerts work when the app is closed. Scheduled cloud delivery
        requires your configured server. Quiet hours: {state.profile.quietStart}
        –{state.profile.quietEnd}.
      </Text>
      <View style={native.wrap}>
        {(["routine", "events", "streak", "circle", "groceries"] as const).map(
          (kind) => (
            <NativeButton
              key={kind}
              text={(state.planning.notificationPrefs[kind] ? "✓ " : "") + kind}
              onPress={() =>
                update((s) => ({
                  ...s,
                  planning: {
                    ...s.planning,
                    notificationPrefs: {
                      ...s.planning.notificationPrefs,
                      [kind]: !s.planning.notificationPrefs[kind],
                    },
                  },
                }))
              }
            />
          ),
        )}
      </View>
      <View style={native.wrap}>
        {(["local", "email", "push"] as const).map((channel) => (
          <NativeButton
            key={channel}
            text={
              (state.planning.notificationPrefs.channels[0] === channel
                ? "✓ "
                : "") + channel
            }
            onPress={() =>
              update((s) => ({
                ...s,
                planning: {
                  ...s.planning,
                  notificationPrefs: {
                    ...s.planning.notificationPrefs,
                    channels: [channel],
                  },
                },
              }))
            }
          />
        ))}
      </View>
      <NativeButton
        text="Allow & schedule local reminders"
        onPress={() => void allow().catch((e) => setStatus(e.message))}
      />
      <NativeButton
        text="Register this device for cloud push"
        onPress={() => void push()}
      />
      <NativeButton
        text="Queue next week’s cloud reminders"
        onPress={async () => {
          try {
            if (!backend) throw Error("Connect Supabase first.");
            const {
              data: { user },
            } = await backend.auth.getUser();
            if (!user) throw Error("Sign in first.");
            const prefs = await backend
              .from("notification_preferences")
              .upsert({
                owner_id: user.id,
                timezone: state.profile.timezone,
                quiet_start: state.profile.quietStart,
                quiet_end: state.profile.quietEnd,
                preferences: state.planning.notificationPrefs,
              });
            if (prefs.error) throw prefs.error;
            let count = 0;
            for (const r of planReminders(
              state,
              new Date(Date.now() + 60000),
              new Date(Date.now() + 7 * 86400000),
            ).filter((r) => r.channel !== "local")) {
              const result = await backend.rpc("enqueue_reminder", {
                claimed_owner: user.id,
                reminder_key: r.id,
                scheduled: r.at,
                delivery_channel: r.channel,
                content: {
                  title: r.title,
                  body: r.body,
                  kind: r.kind,
                  deepLink: r.deepLink,
                },
              });
              if (result.error) throw result.error;
              count++;
            }
            setStatus(
              `${count} cloud reminders registered. Provider setup is required for delivery.`,
            );
          } catch (e) {
            setStatus((e as Error).message);
          }
        }}
      />
      <Text style={native.muted}>{status}</Text>
    </View>
  );
}
