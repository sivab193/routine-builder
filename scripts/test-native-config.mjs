import { createRequire } from "node:module";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const app = path.resolve("apps/mobile"),
  require = createRequire(path.join(app, "package.json")),
  cli = path.join(
    path.dirname(require.resolve("expo/package.json")),
    "bin/cli",
  );
const result = spawnSync(
  process.execPath,
  [cli, "config", "--type", "introspect", "--json"],
  { cwd: app, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
);
if (result.status !== 0)
  throw Error(result.stderr || "Native config inspection failed");
const config = JSON.parse(result.stdout),
  mods = config._internal.modResults,
  manifest = mods.android.manifest.manifest;
assert(!JSON.stringify(manifest).includes("ACCESS_BACKGROUND_LOCATION"));
assert(!JSON.stringify(manifest).includes("FOREGROUND_SERVICE_LOCATION"));
assert(!(mods.ios.infoPlist.UIBackgroundModes ?? []).includes("location"));
assert(
  mods.ios.entitlements["com.apple.security.application-groups"].includes(
    "group.dev.siv19.routine",
  ),
);
for (const name of ["RoutineToday", "RoutineCountdown"])
  assert(
    manifest.application[0].receiver.some(
      (r) => r.$["android:name"] === ".widget." + name,
    ),
  );
const android = config.plugins.find(
  (p) => Array.isArray(p) && p[0] === "react-native-android-widget",
)[1];
assert(android.widgets.every((w) => w.widgetCategory.split('|').includes('home_screen')&&w.widgetCategory.split('|').includes('not_keyguard')));
const ios = config.plugins.find(
  (p) => Array.isArray(p) && p[0] === "expo-widgets",
)[1];
assert.deepEqual(ios.widgets.map((w) => w.name).sort(), [
  "RoutineCountdown",
  "RoutineToday",
]);
assert(!ios.enablePushNotifications);
console.log(
  "PASS native widget receivers, app-group entitlement, families and foreground-only location configuration",
);
if (process.argv.includes("--generated")) {
  const androidManifest = await readFile(
    path.join(app, "android/app/src/main/AndroidManifest.xml"),
    "utf8",
  );
  assert(androidManifest.includes(".widget.RoutineToday"));
  assert(androidManifest.includes(".widget.RoutineCountdown"));
  // Linux/macOS CI generates the actual extension target; Xcode compilation is a separate check.
  const swift = await readFile(
    path.join(app, "ios/ExpoWidgetsTarget/index.swift"),
    "utf8",
  );
  assert(swift.includes("RoutineToday"));
  assert(swift.includes("RoutineCountdown"));
  console.log(
    "PASS generated Android providers and iOS widget-extension bundle",
  );
}
