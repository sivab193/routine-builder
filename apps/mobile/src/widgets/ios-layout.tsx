import { Text, VStack } from "@expo/ui/swift-ui";
import {
  font,
  foregroundStyle,
  padding,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";
import type { WidgetSnapshot } from "@routine/core";
import type { Timeline } from "./model";
const Today = createWidget("RoutineToday", (p: WidgetSnapshot) => {
  "widget";
  return (
    <VStack
      modifiers={[
        padding({ all: 12 }),
        widgetURL("routine-builder:///?screen=today"),
      ]}
    >
      <Text
        modifiers={[
          font({ size: 16, weight: "bold" }),
          foregroundStyle("#659245"),
        ]}
      >
        routine.
      </Text>
      <Text modifiers={[font({ size: 24, weight: "bold" })]}>
        {p.enabled ? `${p.progress}% today` : "Open Routine Builder"}
      </Text>
      <Text>
        {p.enabled
          ? `${p.streak} ${p.streakUnit} streak`
          : "Enable widgets in the app"}
      </Text>
      <Text modifiers={[font({ size: 12 })]}>
        {p.enabled ? p.next : "Private by default"}
      </Text>
    </VStack>
  );
});
const Countdown = createWidget("RoutineCountdown", (p: WidgetSnapshot) => {
  "widget";
  return (
    <VStack
      modifiers={[
        padding({ all: 12 }),
        widgetURL("routine-builder:///?screen=events"),
      ]}
    >
      <Text
        modifiers={[
          font({ size: 16, weight: "bold" }),
          foregroundStyle("#659245"),
        ]}
      >
        routine.
      </Text>
      <Text modifiers={[font({ size: 19, weight: "bold" })]}>
        {p.enabled ? p.eventTitle : "Open Routine Builder"}
      </Text>
      <Text>
        {p.enabled && p.eventAt
          ? p.eventRemaining
          : "Choose a countdown in the app"}
      </Text>
    </VStack>
  );
});
export async function updateWidgets(entries: Timeline) {
  const final = entries.at(-1)!;
  const all = [
    ...entries,
    {
      at: new Date(Date.parse(final.snapshot.validUntil)).toISOString(),
      snapshot: { ...final.snapshot, enabled: false },
    },
  ];
  for (const widget of [Today, Countdown])
    widget.updateTimeline(
      all.map((e) => ({ date: new Date(e.at), props: e.snapshot })),
    );
}
