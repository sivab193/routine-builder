import "./src/runtime";
import { Platform, TurboModuleRegistry } from "react-native";
if (Platform.OS === "android" && TurboModuleRegistry.get("AndroidWidget")) {
  const { registerWidgetTaskHandler } = require("react-native-android-widget");
  const { widgetTaskHandler } = require("./src/widgets/bridge.android");
  registerWidgetTaskHandler(widgetTaskHandler);
}
import "expo-router/entry";
