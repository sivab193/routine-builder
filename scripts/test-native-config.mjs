import { createRequire } from "node:module";
import path from "node:path";
import { readFile } from "node:fs/promises";
import fs from "node:fs";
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
const metroConfig = require(path.join(app, "metro.config.js"));
const patterns = Array.isArray(metroConfig.resolver.blockList)
  ? metroConfig.resolver.blockList
  : [metroConfig.resolver.blockList];
assert.equal(
  new Set(patterns.filter(Boolean).map((pattern) => pattern.flags)).size,
  1,
  "Metro ignore patterns must have matching flags so its file map can combine them.",
);
const resolver = require(
  require.resolve("metro-resolver", {
    paths: [path.dirname(require.resolve("expo/metro-config"))],
  }),
);
const resolutionContext = {
  allowHaste: false,
  assetExts: new Set(metroConfig.resolver.assetExts),
  customResolverOptions: {},
  disableHierarchicalLookup: false,
  doesFileExist: (p) => fs.existsSync(p),
  dev: true,
  extraNodeModules: {},
  getPackage: () => null,
  getPackageForModule: () => null,
  fileSystemLookup: (p) => {
    try {
      const stat = fs.statSync(p);
      return {
        exists: true,
        type: stat.isDirectory() ? "d" : "f",
        realPath: fs.realpathSync(p),
      };
    } catch {
      return { exists: false };
    }
  },
  mainFields: ["react-native", "browser", "main"],
  originModulePath: path.join(app, "src/widgets-panel.tsx"),
  nodeModulesPaths: [],
  preferNativePlatform: true,
  resolveAsset: () => null,
  redirectModulePath: (p) => p,
  resolveHasteModule: () => null,
  resolveHastePackage: () => null,
  sourceExts: metroConfig.resolver.sourceExts,
  unstable_conditionNames: [],
  unstable_conditionsByPlatform: {},
  unstable_enablePackageExports: false,
  unstable_incrementalResolution: false,
  unstable_logWarning: () => {},
};
for (const platform of ["android", "ios", "web"]) {
  const resolved = resolver.resolve(
    resolutionContext,
    "./widgets/bridge",
    platform,
  );
  assert.equal(resolved.type, "sourceFile");
  assert(
    resolved.filePath.endsWith(
      platform === "web" ? "bridge.tsx" : `bridge.${platform}.tsx`,
    ),
    "Metro must resolve the " +
      platform +
      " widget adapter instead of the web fallback.",
  );
}
console.log(
  "PASS Metro resolves Android/iOS widget adapters and the web fallback correctly.",
);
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
assert(
  android.widgets.every(
    (w) =>
      w.widgetCategory.split("|").includes("home_screen") &&
      w.widgetCategory.split("|").includes("not_keyguard"),
  ),
);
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
