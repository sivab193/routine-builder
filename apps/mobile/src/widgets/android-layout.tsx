import {
  FlexWidget,
  TextWidget,
  requestWidgetUpdate,
  type WidgetTaskHandlerProps,
} from "react-native-android-widget";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { readableWidget, type WidgetSnapshot } from "@routine/core";
import { widgetStorageKey, type Timeline } from "./model";
function Widget({
  snapshot,
  countdown = false,
}: {
  snapshot: WidgetSnapshot | null;
  countdown?: boolean;
}) {
  const s = readableWidget(snapshot);
  return (
    <FlexWidget
      style={{
        width: "match_parent",
        height: "match_parent",
        backgroundColor: "#182013",
        borderRadius: 20,
        padding: 18,
        justifyContent: "center",
      }}
      clickAction="OPEN_URI"
      clickActionData={{
        uri: countdown
          ? "routine-builder:///?screen=events"
          : "routine-builder:///?screen=today",
      }}
    >
      <TextWidget
        text="routine."
        style={{ fontSize: 16, color: "#c4ed91", fontWeight: "bold" }}
      />
      <TextWidget
        text={
          !s
            ? "Open the app to refresh"
            : countdown
              ? s.eventTitle
              : `${s.progress}% today · ${s.streak} ${s.streakUnit} streak`
        }
        style={{ fontSize: 20, color: "#f0f1e9", marginTop: 10 }}
        maxLines={2}
      />
      <TextWidget
        text={
          !s
            ? "Widget details stay private until enabled"
            : countdown
              ? s.eventAt
                ? s.eventRemaining
                : "Choose a countdown in Widget settings"
              : s.next
        }
        style={{ fontSize: 12, color: "#b3c1a8", marginTop: 8 }}
        maxLines={2}
      />
    </FlexWidget>
  );
}
function current(entries: Timeline) {
  return (
    entries.filter((e) => Date.parse(e.at) <= Date.now()).at(-1)?.snapshot ??
    null
  );
}
export async function updateWidgets(entries: Timeline) {
  const snapshot = current(entries);
  for (const widgetName of ["RoutineToday", "RoutineCountdown"])
    await requestWidgetUpdate({
      widgetName,
      renderWidget: () => (
        <Widget
          snapshot={snapshot}
          countdown={widgetName === "RoutineCountdown"}
        />
      ),
    });
}
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  if (props.widgetAction === "WIDGET_DELETED") return;
  let entries: Timeline = [];
  try {
    entries = JSON.parse(
      (await AsyncStorage.getItem(widgetStorageKey)) ?? "[]",
    );
    if (!Array.isArray(entries)) entries = [];
  } catch {}
  props.renderWidget(
    <Widget
      snapshot={current(entries)}
      countdown={props.widgetInfo.widgetName === "RoutineCountdown"}
    />,
  );
}
