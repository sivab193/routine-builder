import type { Timeline } from "./model";
import { TurboModuleRegistry } from "react-native";
const supported = () => !!TurboModuleRegistry.get("AndroidWidget");
export async function updateWidgets(entries: Timeline) {
  if (!supported()) return;
  const layout = await import("./android-layout");
  await layout.updateWidgets(entries);
}
export async function widgetTaskHandler(
  props: import("react-native-android-widget").WidgetTaskHandlerProps,
) {
  if (!supported()) return;
  const layout = await import("./android-layout");
  await layout.widgetTaskHandler(props);
}
