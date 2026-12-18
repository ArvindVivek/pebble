import http from "node:http";
import fs from "node:fs";
import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createRun, resetRuns } from "./store";
import { runCastingChecks } from "./casting";

// Browser-backed: skipped when Playwright's Chromium is not installed here.
const hasChromium = fs.existsSync(chromium.executablePath());

const page = `<!doctype html><html><head><title>Plain page</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  </head><body>
  <h1>Welcome</h1>
  <p>This page is simple and clear.</p>
  <button disabled>Send</button>
  <a href="/">Home</a>
  </body></html>`;

describe.skipIf(!hasChromium)("casting checks", () => {
  let server: http.Server;
  let baseUrl = "";

  beforeAll(async () => {
    resetRuns();
    server = http.createServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(page);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("no port");
    baseUrl = `http://127.0.0.1:${address.port}/`;
  }, 30_000);

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  test(
    "a disabled control is not reported as a keyboard gap",
    async () => {
      const handle = createRun(baseUrl, "Check casting", 4);
      const context = await runCastingChecks(handle);
      expect(context.checks.map((c) => c.id)).toEqual([
        "phone-layout",
        "unexplained-words",
        "page-weight",
        "tab-reach",
        "contrast",
      ]);
      const tabReach = context.checks.find((c) => c.id === "tab-reach");
      expect(tabReach?.flagged).toBe(false);
      expect(tabReach?.evidence).toBe("Every control is reachable with Tab");
    },
    60_000,
  );
});
