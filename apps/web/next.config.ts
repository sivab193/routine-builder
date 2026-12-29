import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@routine/core", "@routine/ui", "@routine/api-client"],
};
export default config;
