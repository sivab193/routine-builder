import { useEffect, useState, useRef } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Share,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import CloudPanel from "../src/cloud-panel";
import TrackersPanel from "../src/trackers-panel";
import NativeModules from "../src/native-modules";
import NativeFoodSearch from "../src/food-search";
import NativeBackups from "../src/backups";
import NativeRecordSync from "../src/record-sync-panel";
import NativeReminders from "../src/reminders-panel";
import WidgetsPanel from "../src/widgets-panel";
import SharedGroceries from "../src/shared-groceries";
import AccountDelete from "../src/account-delete";
import RestTimer, { startRest, cancelRest } from "../src/rest-timer";
import WorkoutTools from "../src/workout-tools";
import { MealPhotos } from "../src/editors";
import { useLocalSearchParams } from "expo-router";
import * as Notifications from "expo-notifications";
import * as Linking from "expo-linking";
import * as Crypto from "expo-crypto";
import {
  initialState,
  dayKey,
  generateDay,
  reconcileDay,
  parseWorkspace,
  awardCompletion,
  progress,
  streak,
  weeklyStreak,
  settleMissedDays,
  exercises,
  workoutVolume,
  type State,
} from "@routine/core";
import { colors } from "@routine/ui";
import { pauseDeviceSync } from "@routine/api-client";
const id = () => Crypto.randomUUID();
export default function Mobile() {
  const params = useLocalSearchParams<{ screen?: string }>();
  const [moreSection, setMoreSection] = useState("");
  const [moreRequest, setMoreRequest] = useState(0);
  function openScreen(screen: string) {
    setMoreRequest((n) => n + 1);
    const tabs: Record<string, string> = {
      today: "Today",
      gym: "Gym",
      meals: "Meals",
      groceries: "Groceries",
    };
    if (tabs[screen]) setTab(tabs[screen]);
    else {
      const sections: Record<string, string> = {
        events: "Events",
        travel: "Travel",
        finance: "Finance",
        wardrobe: "Wardrobe",
        circles: "Circles",
        routines: "Routines",
        review: "Review",
        settings: "Settings",
      };
      setMoreSection(sections[screen] ?? "");
      setTab("More");
    }
  }
  useEffect(() => {
    if (params.screen) openScreen(params.screen);
  }, [params.screen]);
  useEffect(() => {
    const sub = Linking.addEventListener("url", ({ url }) => {
      try {
        const screen = new URL(url).searchParams.get("screen");
        if (screen) openScreen(screen);
      } catch {}
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse) => {
      const deepLink = response.notification.request.content.data?.deepLink;
      if (typeof deepLink === "string")
        try {
          openScreen(
            new URL(deepLink, "https://routine.local").searchParams.get(
              "screen",
            ) ?? "today",
          );
        } catch {}
    };
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    void Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (r) open(r);
      })
      .catch(() => {});
    return () => sub.remove();
  }, []);
  const canSave = useRef(true);
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const [state, setState] = useState<State>(initialState),
    [ready, setReady] = useState(false),
    [tab, setTab] = useState("Today"),
    [food, setFood] = useState(""),
    [kcal, setKcal] = useState(""),
    [protein, setProtein] = useState(""),
    [grocery, setGrocery] = useState(""),
    [custom, setCustom] = useState(""),
    [exerciseSearch, setExerciseSearch] = useState(""),
    [clock, setClock] = useState(new Date());
  useEffect(() => {
    AsyncStorage.getItem("routine-builder:v1")
      .then((raw) => {
        if (raw) {
          const data = parseWorkspace(JSON.parse(raw));
          if (data.version === 1) setState({ ...initialState(), ...data });
        }
      })
      .catch(() => {
        canSave.current = false;
        Alert.alert(
          "Storage unavailable",
          "Your saved workspace could not be opened.",
        );
      })
      .finally(() => setReady(true));
    const timer = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const today = dayKey(clock, state.profile.timezone, state.profile.boundary);
  useEffect(() => {
    if (!ready || !state.planning.followDeviceTimezone) return;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timezone && timezone !== state.profile.timezone)
      setState((s) => ({ ...s, profile: { ...s.profile, timezone } }));
  }, [
    ready,
    clock,
    state.planning.followDeviceTimezone,
    state.profile.timezone,
  ]);
  useEffect(() => {
    if (!ready) return;
    setState((s) => {
      if (s.days[today]) return s;
      const next = settleMissedDays(s, today);
      return {
        ...next,
        days: {
          ...next.days,
          [today]: generateDay(today, next.blocks, next.restDays),
        },
      };
    });
  }, [ready, today, !!state.days[today]]);
  useEffect(() => {
    if (ready && canSave.current)
      writes.current = writes.current
        .then(() =>
          AsyncStorage.setItem("routine-builder:v1", JSON.stringify(state)),
        )
        .catch(() =>
          Alert.alert(
            "Could not save",
            "Please keep the app open and free some device storage.",
          ),
        );
  }, [state, ready]);
  function update(fn: (s: State) => State) {
    setState((s) =>
      awardCompletion(
        reconcileDay(fn(JSON.parse(JSON.stringify(s))), today),
        today,
      ),
    );
  }
  const day =
    state.days[today] ?? generateDay(today, state.blocks, state.restDays);
  const total = state.meals
    .filter((m) => m.date === today)
    .reduce((n, m) => n + m.kcal, 0);
  function start() {
    update((s) => ({
      ...s,
      activeWorkout: s.activeWorkout ?? {
        id: id(),
        name: "My workout",
        date: today,
        startedAt: new Date().toISOString(),
        exercises: [],
      },
    }));
    setTab("Gym");
  }
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.brand}>
          routine<Text style={{ color: colors.accent }}>.</Text>
        </Text>
        <Text style={styles.badge}>OFFLINE READY</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>
          {clock.toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </Text>
        <Text style={styles.title}>
          {tab === "Today"
            ? "A little better,\nevery day."
            : tab === "More"
              ? "Room to be you."
              : tab + "."}
        </Text>
        <Text style={styles.subtitle}>
          A little structure. A lot of room to be you.
        </Text>
        {tab === "Today" && (
          <>
            <View style={styles.hero}>
              <Text style={styles.eyebrow}>TODAY’S MOMENTUM</Text>
              <Text style={styles.heroTitle}>{progress(day)}% of your day</Text>
              <Text style={styles.heroText}>
                {day.rest
                  ? "Enjoy your rest. It’s part of the rhythm."
                  : `${day.blocks.filter((b) => b.status === "done").length} little wins. Your next one is right here.`}
              </Text>
              <Text style={styles.streak}>
                {state.planning.streakMode === "weekly"
                  ? weeklyStreak(state.days, today, state.planning.weeklyGoal)
                  : streak(state.days, today)}{" "}
                {state.planning.streakMode === "weekly" ? "week" : "day"} streak
                · {state.freezeBank} freezes saved
              </Text>
            </View>
            <Text style={styles.section}>Your daily rhythm</Text>
            {day.blocks.map((b) => (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: b.status === "done" }}
                key={b.id}
                onPress={() =>
                  update((s) => {
                    const block = s.days[today].blocks.find(
                      (x) => x.id === b.id,
                    )!;
                    block.status = block.status === "done" ? "pending" : "done";
                    return s;
                  })
                }
                style={styles.row}
              >
                <View
                  style={[styles.marker, { backgroundColor: colors[b.module] }]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{b.title}</Text>
                  <Text style={styles.meta}>
                    {b.time} · {b.module} ·{" "}
                    {b.required ? "Required" : "Optional"}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.check,
                    b.status === "done" && {
                      backgroundColor: colors.accent,
                      color: "#26321e",
                    },
                  ]}
                >
                  {b.status === "done" ? "✓" : "○"}
                </Text>
              </Pressable>
            ))}
            <View style={styles.actions}>
              <Action text="Start workout" onPress={start} />
              <Action text="Log meal" onPress={() => setTab("Meals")} />
              <Action
                text="+ 250 ml water"
                onPress={() =>
                  update((s) => ({
                    ...s,
                    water: { ...s.water, [today]: (s.water[today] ?? 0) + 250 },
                  }))
                }
              />
            </View>
          </>
        )}
        {tab === "Gym" && (
          <>
            {!state.activeWorkout ? (
              <Action text="Start a fresh workout" onPress={start} />
            ) : (
              <>
                <View style={styles.card}>
                  <Text style={styles.section}>{state.activeWorkout.name}</Text>
                  <Text style={styles.meta}>
                    {workoutVolume(state.activeWorkout)} {state.profile.units}{" "}
                    volume
                  </Text>
                  {state.activeWorkout.exercises.map((e, ei) => (
                    <View key={e.id} style={{ marginTop: 24 }}>
                      <Text style={styles.rowTitle}>{e.name}</Text>
                      {e.sets.map((set, si) => (
                        <View key={set.id} style={styles.setRow}>
                          <Text style={styles.meta}>{si + 1}</Text>
                          <TextInput
                            accessibilityLabel="Weight"
                            style={styles.setInput}
                            keyboardType="decimal-pad"
                            value={String(set.weight)}
                            onChangeText={(v) =>
                              update((s) => {
                                s.activeWorkout!.exercises[ei].sets[si].weight =
                                  Number(v) || 0;
                                return s;
                              })
                            }
                          />
                          <TextInput
                            accessibilityLabel="Reps"
                            style={styles.setInput}
                            keyboardType="number-pad"
                            value={String(set.reps)}
                            onChangeText={(v) =>
                              update((s) => {
                                s.activeWorkout!.exercises[ei].sets[si].reps =
                                  Number(v) || 0;
                                return s;
                              })
                            }
                          />
                          <Pressable
                            accessibilityLabel="Complete set"
                            onPress={() => {
                              update((s) => {
                                s.activeWorkout!.exercises[ei].sets[si].done =
                                  !set.done;
                                return s;
                              });
                              if (!set.done)
                                void startRest(
                                  e.restSeconds ?? state.planning.restSeconds,
                                  state,
                                ).catch(() => {});
                            }}
                          >
                            <Text style={styles.check}>
                              {set.done ? "✓" : "○"}
                            </Text>
                          </Pressable>
                        </View>
                      ))}
                      <Action
                        text="Add set"
                        onPress={() =>
                          update((s) => {
                            s.activeWorkout!.exercises[ei].sets.push({
                              id: id(),
                              weight: e.sets.at(-1)?.weight ?? 0,
                              reps: 8,
                              done: false,
                              warmup: false,
                            });
                            return s;
                          })
                        }
                      />
                    </View>
                  ))}
                </View>
                <WorkoutTools state={state} update={update} />
                <Text style={styles.section}>Add an exercise</Text>
                <Input
                  placeholder="Search exercises"
                  value={exerciseSearch}
                  onChangeText={setExerciseSearch}
                />
                {exercises
                  .filter((e) =>
                    (e.name + " " + e.muscle)
                      .toLowerCase()
                      .includes(exerciseSearch.toLowerCase()),
                  )
                  .slice(0, 40)
                  .map((e) => (
                    <Pressable
                      key={e.name}
                      style={styles.row}
                      onPress={() =>
                        update((s) => {
                          s.activeWorkout!.exercises.push({
                            id: id(),
                            name: e.name,
                            muscle: e.muscle,
                            sets: Array.from({ length: 3 }, () => ({
                              id: id(),
                              weight: 0,
                              reps: 8,
                              done: false,
                              warmup: false,
                            })),
                          });
                          return s;
                        })
                      }
                    >
                      <Text style={styles.rowTitle}>{e.name}</Text>
                      <Text style={styles.meta}>＋</Text>
                    </Pressable>
                  ))}
                <Action
                  text="Finish workout"
                  onPress={() => {
                    if (
                      !state.activeWorkout?.exercises.some((e) =>
                        e.sets.some((s) => s.done),
                      )
                    )
                      return Alert.alert(
                        "One little set first",
                        "Complete at least one set to save your workout.",
                      );
                    update((s) => ({
                      ...s,
                      workouts: [
                        {
                          ...s.activeWorkout!,
                          finishedAt: new Date().toISOString(),
                        },
                        ...s.workouts,
                      ],
                      activeWorkout: undefined,
                    }));
                    void cancelRest().catch(() => {});
                    Alert.alert("Workout saved", "That effort adds up.");
                  }}
                />
              </>
            )}
            <Text style={styles.section}>Training history</Text>
            {state.workouts.map((w) => (
              <View key={w.id} style={styles.card}>
                <Text style={styles.rowTitle}>{w.name}</Text>
                <Text style={styles.meta}>
                  {w.date} · {workoutVolume(w)} {state.profile.units} volume
                </Text>
              </View>
            ))}
          </>
        )}
        {tab === "Meals" && (
          <>
            <NativeFoodSearch update={update} today={today} />
            <MealPhotos state={state} update={update} today={today} />
            <View style={styles.hero}>
              <Text style={styles.heroTitle}>
                {total} / {state.profile.kcal} kcal
              </Text>
              <Text style={styles.heroText}>
                Water: {state.water[today] ?? 0} / {state.profile.water} ml
              </Text>
              <Action
                text="A little water · +250 ml"
                onPress={() =>
                  update((s) => ({
                    ...s,
                    water: { ...s.water, [today]: (s.water[today] ?? 0) + 250 },
                  }))
                }
              />
            </View>
            <View style={styles.card}>
              <Text style={styles.section}>Log a meal</Text>
              <Input
                placeholder="What’s on your plate?"
                value={food}
                onChangeText={setFood}
              />
              <Input
                placeholder="Calories (kcal)"
                value={kcal}
                onChangeText={setKcal}
                numeric
              />
              <Input
                placeholder="Protein (g)"
                value={protein}
                onChangeText={setProtein}
                numeric
              />
              <Action
                text="Save meal"
                onPress={() => {
                  if (
                    !food.trim() ||
                    !Number.isFinite(Number(kcal)) ||
                    Number(kcal) < 0
                  )
                    return;
                  update((s) => ({
                    ...s,
                    meals: [
                      ...s.meals,
                      {
                        id: id(),
                        date: today,
                        name: food.trim(),
                        type: "Snack",
                        kcal: Number(kcal),
                        protein: Number(protein) || 0,
                        carbs: 0,
                        fat: 0,
                      },
                    ],
                  }));
                  setFood("");
                  setKcal("");
                  setProtein("");
                }}
              />
            </View>
            {state.meals
              .filter((m) => m.date === today)
              .map((m) => (
                <View style={styles.row} key={m.id}>
                  <Text style={styles.rowTitle}>{m.name}</Text>
                  <Text style={styles.meta}>{m.kcal} kcal</Text>
                </View>
              ))}
          </>
        )}
        {tab === "Groceries" && (
          <>
            <View style={styles.card}>
              <Input
                placeholder="Add an essential"
                value={grocery}
                onChangeText={setGrocery}
              />
              <Action
                text="Add to weekly list"
                onPress={() => {
                  if (!grocery.trim()) return;
                  update((s) => {
                    s.lists[0] ??= {
                      id: id(),
                      name: "Weekly essentials",
                      items: [],
                    };
                    s.lists[0].items.push({
                      id: id(),
                      name: grocery.trim(),
                      quantity: "1",
                      checked: false,
                      category: "Other",
                    });
                    return s;
                  });
                  setGrocery("");
                }}
              />
            </View>
            {state.lists.map((list) => (
              <View key={list.id}>
                <Text style={styles.section}>{list.name}</Text>
                {list.items.map((item) => (
                  <Pressable
                    key={item.id}
                    style={styles.row}
                    onPress={() =>
                      update((s) => {
                        const row = s.lists
                          .find((x) => x.id === list.id)!
                          .items.find((x) => x.id === item.id)!;
                        row.checked = !row.checked;
                        return s;
                      })
                    }
                  >
                    <Text style={styles.rowTitle}>{item.name}</Text>
                    <Text style={styles.check}>{item.checked ? "✓" : "○"}</Text>
                  </Pressable>
                ))}
                <Action
                  text="Finish shopping"
                  onPress={() =>
                    update((s) => {
                      s.lists.find((x) => x.id === list.id)!.completedAt =
                        today;
                      return s;
                    })
                  }
                />
              </View>
            ))}
          </>
        )}
        {tab === "More" && (
          <>
            <NativeModules
              state={state}
              update={update}
              today={today}
              initialScreen={moreSection}
              initialRequest={moreRequest}
            />
            <AccountDelete />
            <NativeBackups
              state={state}
              onRestore={(data) => {
                canSave.current = true;
                setState(data);
              }}
            />
            <TrackersPanel state={state} today={today} update={update} />
            <Action
              text="Export local backup"
              onPress={async () => {
                const raw = canSave.current
                  ? JSON.stringify(state, null, 2)
                  : await AsyncStorage.getItem("routine-builder:v1");
                await Share.share({
                  title: "Routine Builder backup",
                  message: raw ?? "",
                });
              }}
            />
            <View style={styles.card}>
              <Text style={styles.section}>Your own little routine</Text>
              <Text style={styles.subtitle}>
                Reading, sleep, medication, chores. A custom block for whatever
                matters.
              </Text>
              <Input
                placeholder="What would you like to keep track of?"
                value={custom}
                onChangeText={setCustom}
              />
              <Action
                text="Add daily block"
                onPress={() => {
                  if (!custom.trim()) return;
                  update((s) => ({
                    ...s,
                    blocks: [
                      ...s.blocks,
                      {
                        id: id(),
                        title: custom.trim(),
                        module: "custom",
                        time: "09:00",
                        required: false,
                        days: [0, 1, 2, 3, 4, 5, 6],
                      },
                    ],
                  }));
                  setCustom("");
                  Alert.alert(
                    "A little room made",
                    "Your new block appears from tomorrow.",
                  );
                }}
              />
            </View>
            <View style={styles.card}>
              <Text style={styles.section}>Private by default.</Text>
              <Text style={styles.subtitle}>
                Your logs stay on this device until you enable private sync or
                explicitly publish selected records. More includes configurable
                modules, backups and notification controls.
              </Text>
              <Text style={styles.meta}>
                No background location permissions. No AI dependency.
              </Text>
            </View>
          </>
        )}
        <View style={{ display: tab === "More" ? "flex" : "none" }}>
          <CloudPanel
            state={state}
            onRestore={(data) => {
              void pauseDeviceSync()
                .then(() => {
                  canSave.current = true;
                  setState(data);
                })
                .catch((e) => Alert.alert("Could not pause sync", e.message));
            }}
          />
        </View>
        <NativeRecordSync
          state={state}
          visible={tab === "More"}
          onRestore={(data) => {
            canSave.current = true;
            setState(data);
          }}
        />
        <NativeReminders
          state={state}
          update={update}
          visible={tab === "More"}
        />
        <RestTimer state={state} update={update} visible={tab === "Gym"} />
        <WidgetsPanel
          state={state}
          visible={tab === "More"}
          ready={ready && canSave.current}
        />
        <SharedGroceries state={state} visible={tab === "Groceries"} />
        <Text style={styles.footer}>
          Just yours, by default. · Native preview
        </Text>
      </ScrollView>
      <View style={styles.nav}>
        {["Today", "Gym", "Meals", "Groceries", "More"].map((t) => (
          <Pressable
            key={t}
            style={styles.navItem}
            onPress={() => setTab(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
          >
            <Text
              style={[styles.navText, tab === t && { color: colors.accent }]}
            >
              {t}
            </Text>
            <View
              style={[
                styles.navDot,
                tab === t && { backgroundColor: colors.accent },
              ]}
            />
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}
function Action({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.action}
      onPress={onPress}
    >
      <Text style={styles.actionText}>{text}</Text>
    </Pressable>
  );
}
function Input({
  placeholder,
  value,
  onChangeText,
  numeric = false,
}: {
  placeholder: string;
  value: string;
  onChangeText: (s: string) => void;
  numeric?: boolean;
}) {
  return (
    <TextInput
      accessibilityLabel={placeholder}
      placeholder={placeholder}
      placeholderTextColor="#718164"
      value={value}
      onChangeText={onChangeText}
      keyboardType={numeric ? "decimal-pad" : "default"}
      style={styles.input}
    />
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: "#2a2e25",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brand: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -1.4,
  },
  badge: { fontSize: 9, letterSpacing: 1, color: colors.muted },
  content: { padding: 24, paddingBottom: 40 },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: "#a5b298",
    marginBottom: 14,
  },
  title: {
    fontSize: 35,
    lineHeight: 44,
    letterSpacing: -1.3,
    color: colors.text,
    fontWeight: "600",
  },
  subtitle: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 18,
  },
  hero: {
    backgroundColor: "#23301b",
    borderColor: "#3c512e",
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    marginVertical: 24,
  },
  heroTitle: { fontSize: 28, color: "#dceccb", fontWeight: "500" },
  heroText: { fontSize: 12, color: "#a7bc94", lineHeight: 22, marginTop: 12 },
  streak: { color: colors.accent, fontSize: 11, marginTop: 22 },
  section: {
    fontSize: 18,
    color: colors.text,
    fontWeight: "600",
    marginVertical: 18,
  },
  row: {
    borderBottomWidth: 1,
    borderColor: "#2a2e25",
    paddingVertical: 21,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    justifyContent: "space-between",
  },
  rowTitle: { color: colors.text, fontSize: 13, flexShrink: 1 },
  meta: { color: colors.muted, fontSize: 10, marginTop: 7, lineHeight: 18 },
  marker: { width: 5, height: 28, borderRadius: 3 },
  check: {
    borderWidth: 1,
    borderColor: "#566348",
    borderRadius: 18,
    width: 29,
    height: 29,
    textAlign: "center",
    lineHeight: 27,
    color: colors.accent,
    fontSize: 18,
  },
  actions: { marginVertical: 20, gap: 10 },
  action: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: colors.accent,
    borderRadius: 8,
    marginTop: 12,
    alignItems: "center",
  },
  actionText: { color: "#26321e", fontSize: 12, fontWeight: "600" },
  card: {
    padding: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "#2a2e25",
    borderRadius: 12,
    marginVertical: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: "#435236",
    borderRadius: 7,
    padding: 14,
    color: colors.text,
    marginVertical: 8,
    fontSize: 13,
    backgroundColor: "#151b11",
  },
  setRow: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    marginVertical: 10,
  },
  setInput: {
    flex: 1,
    color: colors.text,
    padding: 10,
    borderWidth: 1,
    borderColor: "#465638",
    borderRadius: 5,
    textAlign: "center",
  },
  nav: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderColor: "#2a2e25",
    paddingVertical: 15,
    backgroundColor: "#151911",
  },
  navItem: { flex: 1, alignItems: "center", gap: 7 },
  navText: { fontSize: 11, color: colors.muted },
  navDot: { width: 4, height: 4, borderRadius: 2 },
  footer: { color: "#657557", fontSize: 9, textAlign: "center", marginTop: 35 },
});
