import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const nextConfig: NextConfig = {
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  // The dev badge sits over the bottom-left toggles and takes their clicks, so
  // e2e runs against `next dev` would fail on it.
  devIndicators: false,
  // One address for search engines: the www and vercel.app hosts send visitors to https://enthu.xyz.
  // Exact hosts only, so preview deploy URLs keep working.
  async redirects() {
    return ["www.enthu.xyz", "portfolio-enthusiasticoder.vercel.app"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value: host }],
      destination: "https://enthu.xyz/:path*",
      permanent: true,
    }));
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
