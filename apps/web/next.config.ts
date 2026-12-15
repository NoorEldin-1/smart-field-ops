import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const config: NextConfig = {
  // Standalone needs symlinks, which Windows blocks without admin rights; Docker/CI build on Linux.
  output: process.platform === "win32" ? undefined : "standalone",
  outputFileTracingRoot: require("path").join(__dirname, "../../"),
  transpilePackages: ["@sfo/shared"],
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default withNextIntl(config);
