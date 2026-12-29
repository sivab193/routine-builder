const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");
const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, "../..");
config.watchFolders = [...(config.watchFolders ?? []), root];
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, "node_modules"),
  path.resolve(root, "node_modules"),
];
// Keep generated native projects, test devices and web build caches out of Metro.
const prior = config.resolver.blockList;
const generated = [
  path.join(root, ".native-device"),
  path.join(root, "apps/web/.next"),
  ...["android", "ios", "dist"].map((name) => path.join(__dirname, name)),
];
config.resolver.blockList = [
  ...(Array.isArray(prior) ? prior : prior ? [prior] : []),
  ...generated.map(
    (directory) =>
      new RegExp(
        "^" +
          directory
            .split(path.sep)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join("[/\\\\]") +
          "(?:[/\\\\]|$)",
        (Array.isArray(prior) ? prior[0] : prior)?.flags ?? "",
      ),
  ),
];
module.exports = config;
