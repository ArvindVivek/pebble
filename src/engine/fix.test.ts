import { afterEach, describe, expect, it, vi } from "vitest";
import { applyOnceInPage, decideVerdict } from "./fix";

describe("decideVerdict", () => {
  it("is helped when one of two cleared with no outcome drop", () => {
    expect(
      decideVerdict([
        { before: "stuck", after: "stuck", cleared: true },
        { before: "stuck", after: "stuck", cleared: false },
      ]),
    ).toBe("helped");
  });

  it("is no-difference when none cleared", () => {
    expect(
      decideVerdict([
        { before: "stuck", after: "stuck", cleared: false },
        { before: "stuck", after: "stuck", cleared: false },
      ]),
    ).toBe("no-difference");
  });

  it("is worse when any outcome drops even if cleared", () => {
    expect(
      decideVerdict([
        { before: "through", after: "stuck", cleared: true },
        { before: "stuck", after: "stuck", cleared: true },
      ]),
    ).toBe("worse");
  });

  it("is no-difference for an empty array", () => {
    expect(decideVerdict([])).toBe("no-difference");
  });
});

describe("applyOnceInPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("measures the changed box against the screen the screenshot shows, not a wider layout", () => {
    // A phone page with something too wide: the layout grows to 420x907 while the screen stays 390x844.
    const el = { getBoundingClientRect: () => ({ left: 39, top: 422, width: 195, height: 84.4 }), style: { setProperty: () => {} } };
    vi.stubGlobal("window", { innerWidth: 420, innerHeight: 907, visualViewport: { width: 390, height: 844 } });
    vi.stubGlobal("document", { querySelector: () => el });
    const { rect } = applyOnceInPage({ selector: ".cta", kind: "stand-out", replacement: "", target: null, standOut: { color: "red" }, noteCss: "" });
    expect(rect.x).toBeCloseTo(0.1);
    expect(rect.y).toBeCloseTo(0.5);
    expect(rect.w).toBeCloseTo(0.5);
    expect(rect.h).toBeCloseTo(0.1);
  });
});
