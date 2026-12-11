import path from "node:path";

import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  transpilePackages: ["@khoshgolpo/shared"],
  serverExternalPackages: ["mongoose", "livekit-server-sdk"],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
};

export default withNextIntl(nextConfig);
