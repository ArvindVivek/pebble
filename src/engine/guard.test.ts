import { afterEach, describe, expect, test } from "vitest";
import { checkStartUrl, isOwnDemoTarget } from "./guard";

describe("the start URL guard", () => {
  afterEach(() => {
    delete process.env.PEBBLE_ALLOW_LOCAL;
  });

  test("accepts a plain public http URL (IP literal: no DNS in tests)", async () => {
    const check = await checkStartUrl("https://93.184.216.34/some/page", undefined);
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.url.pathname).toBe("/some/page");
  });

  test("adds the scheme when the user pastes a bare host", async () => {
    const check = await checkStartUrl("93.184.216.34", undefined);
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.url.protocol).toBe("http:");
  });

  test("refuses non-http schemes", async () => {
    const check = await checkStartUrl("ftp://93.184.216.34/file", undefined);
    expect(check.ok).toBe(false);
  });

  test("refuses loopback and private addresses", async () => {
    for (const url of ["http://localhost:3000/", "http://127.0.0.1/", "http://10.0.0.5/", "http://192.168.1.10/", "http://172.20.3.4/", "http://169.254.1.1/"]) {
      const check = await checkStartUrl(url, undefined);
      expect(check.ok, url).toBe(false);
      if (!check.ok) expect(check.reason).toContain("private");
    }
  });

  test("allows private addresses when PEBBLE_ALLOW_LOCAL is set", async () => {
    process.env.PEBBLE_ALLOW_LOCAL = "1";
    const check = await checkStartUrl("http://localhost:3000/", undefined);
    expect(check.ok).toBe(true);
  });

  test("allows this app's own host on the demo-target path", () => {
    expect(isOwnDemoTarget(new URL("http://localhost:3000/demo-target/"), "localhost:3000")).toBe(true);
    expect(isOwnDemoTarget(new URL("http://127.0.0.1:3000/demo-target/"), "localhost:3000")).toBe(true);
    expect(isOwnDemoTarget(new URL("http://localhost:3000/other"), "localhost:3000")).toBe(false);
    expect(isOwnDemoTarget(new URL("http://localhost:3000/demo-target/"), "localhost:3001")).toBe(false);
    expect(isOwnDemoTarget(new URL("https://example.com/demo-target/"), "localhost:3000")).toBe(false);
  });
});
