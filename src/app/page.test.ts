import { describe, expect, test } from "vitest";
import { parseUrl } from "./page";

describe("parseUrl", () => {
  test("adds https to a bare host", () => {
    expect(parseUrl("example.com")).toBe("https://example.com/");
    expect(parseUrl("  example.com/start  ")).toBe("https://example.com/start");
  });

  test("keeps a host and port together instead of reading the port as a scheme", () => {
    expect(parseUrl("example.com:8080/start")).toBe("https://example.com:8080/start");
    expect(parseUrl("localhost:3000/demo-target/")).toBe("https://localhost:3000/demo-target/");
  });

  test("keeps an explicit http or https scheme", () => {
    expect(parseUrl("http://example.com/a?b=1")).toBe("http://example.com/a?b=1");
    expect(parseUrl("https://example.com/")).toBe("https://example.com/");
  });

  test("returns null for empty or unparseable input", () => {
    expect(parseUrl("")).toBeNull();
    expect(parseUrl("   ")).toBeNull();
    expect(parseUrl("not a url")).toBeNull();
    expect(parseUrl("https://")).toBeNull();
  });
});
