import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright drives real browsers from the API routes; it must stay a Node dependency, never bundled.
  serverExternalPackages: ["playwright", "playwright-core"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
