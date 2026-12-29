import {
  widgetSnapshot,
  defaultWidgetPreferences,
  type State,
  type WidgetSnapshot,
  type WidgetPreferences,
} from "@routine/core";
export const widgetStorageKey = "routine-widget-timeline:v1";
export { defaultWidgetPreferences };
export type Timeline = { at: string; snapshot: WidgetSnapshot }[];
export function timeline(
  state: State,
  prefs: WidgetPreferences,
  now = new Date(),
): Timeline {
  if (!prefs.enabled)
    return [
      { at: now.toISOString(), snapshot: widgetSnapshot(state, prefs, now) },
    ];
  return Array.from({ length: 49 }, (_, i) => {
    const at = new Date(+now + i * 30 * 60000);
    return { at: at.toISOString(), snapshot: widgetSnapshot(state, prefs, at) };
  });
}
