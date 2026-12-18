import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright drives real browsers from the API routes; it must stay a Node dependency, never bundled.
  serverExternalPackages: ["playwright", "playwright-core", "@sparticuz/chromium"],
  // The serverless Chromium archive is read from disk at run time, so file tracing cannot see it.
  outputFileTracingIncludes: {
    "/api/runs": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/api/runs/[id]/fix": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/api/runs/[id]/events": ["./fixtures/runs/demo/**"],
    "/api/runs/[id]/captures/[file]": ["./fixtures/runs/demo/**"],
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
