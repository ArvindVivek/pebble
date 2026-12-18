import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright drives real browsers from the API routes; it must stay a Node dependency, never bundled.
  serverExternalPackages: ["playwright", "playwright-core", "@sparticuz/chromium"],
  // Files read from disk at run time, which file tracing cannot see: the
  // serverless Chromium archive, playwright-core's data files (browsers.json),
  // and the recorded demo run.
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./node_modules/@sparticuz/chromium/bin/**",
      "./node_modules/playwright-core/**",
      "./fixtures/runs/demo/**",
    ],
  },
  // The demo site's pages link to each other relatively, so its entry must be
  // index.html itself; /demo-target/ would be trimmed to /demo-target and 404.
  async redirects() {
    return [
      { source: "/demo-target", destination: "/demo-target/index.html", permanent: false },
    ];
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

export default nextConfig;
