import { describe, expect, it } from "vitest";
import { decideVerdict } from "./fix";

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
