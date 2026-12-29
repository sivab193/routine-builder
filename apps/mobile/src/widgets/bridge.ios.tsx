import type { Timeline } from "./model";
import { requireOptionalNativeModule } from "expo";
const supported = () => !!requireOptionalNativeModule("ExpoWidgets");
export async function updateWidgets(entries: Timeline) {
  if (!supported()) return;
  const layout = await import("./ios-layout");
  await layout.updateWidgets(entries);
}
