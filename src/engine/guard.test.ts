import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { lookupMock } = vi.hoisted(() => ({
  lookupMock: vi.fn<(host: string) => Promise<{ address: string; family: number }[]>>(),
}));

vi.mock("node:dns/promises", () => ({
  default: { lookup: lookupMock },
}));

import { checkStartUrl, isOwnDemoTarget } from "./guard";

describe("the start URL guard", () => {
  beforeEach(() => {
    lookupMock.mockImplementation(async (host: string) => {
      if (host === "rebind.example") return [{ address: "10.0.0.7", family: 4 }];
      if (host === "slow.example") return new Promise(() => {});
      return [{ address: "93.184.216.34", family: 4 }];
    });
  });

  afterEach(() => {
    delete process.env.PEBBLE_ALLOW_LOCAL;
    vi.useRealTimers();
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

  test("does not accept a path that merely starts with the demo-target prefix", () => {
    expect(isOwnDemoTarget(new URL("http://localhost:3000/demo-targeting"), "localhost:3000")).toBe(false);
  });

  test("does not mistake public domains starting with fc or fd for private IPv6", async () => {
    for (const url of ["https://fdic.gov/", "https://fcdn.example/", "https://fe80.example/"]) {
      const check = await checkStartUrl(url, undefined);
      expect(check.ok, url).toBe(true);
    }
  });

  test("refuses IPv6 loopback, unspecified, link-local and IPv4-mapped private addresses", async () => {
    for (const url of [
      "http://[::1]/",
      "http://[::]/",
      "http://[fe90::1]/",
      "http://[fc00::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:10.0.0.1]/",
    ]) {
      const check = await checkStartUrl(url, undefined);
      expect(check.ok, url).toBe(false);
      if (!check.ok) expect(check.reason).toContain("private");
    }
  });

  test("refuses a public-looking hostname that resolves to a private address", async () => {
    const check = await checkStartUrl("https://rebind.example/", undefined);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.reason).toContain("private");
  });

  test("refuses localhost written with a trailing dot", async () => {
    const check = await checkStartUrl("http://localhost./", undefined);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.reason).toContain("private");
  });

  test("fails closed when the DNS lookup times out", async () => {
    vi.useFakeTimers();
    const pending = checkStartUrl("https://slow.example/", undefined);
    await vi.advanceTimersByTimeAsync(3000);
    const check = await pending;
    expect(check.ok).toBe(false);
  });
});
