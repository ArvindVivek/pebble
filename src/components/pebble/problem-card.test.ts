import { describe, expect, it } from "vitest";
import type { Outcome, Verdict } from "@/contracts/run";
import { cropTransform } from "./ProblemCard";
import { outcomeMeta, verdictMeta } from "./VerdictBadge";

describe("cropTransform", () => {
  it("scales the capture so the problem rect fits the crop and pins its corner", () => {
    const crop = cropTransform({ width: 1280, height: 800 }, { x: 0.25, y: 0.5, w: 0.1, h: 0.1 });
    expect(crop).not.toBeNull();
    const { k, tx, ty } = crop!;
    // 132 / (0.1 * 1280) = 1.03125 is smaller than 84 / (0.1 * 800) = 1.05.
    expect(k).toBeCloseTo(1.03125);
    expect(tx).toBeCloseTo(-0.25 * 1280 * k);
    expect(ty).toBeCloseTo(-0.5 * 800 * k);
  });

  it("returns null instead of NaN or Infinity for malformed sizes", () => {
    const cap = { width: 1280, height: 800 };
    expect(cropTransform(cap, { x: 0.1, y: 0.1, w: 0, h: 0.1 })).toBeNull();
    expect(cropTransform(cap, { x: 0.1, y: 0.1, w: 0.1, h: 0 })).toBeNull();
    expect(cropTransform({ width: 0, height: 800 }, { x: 0.1, y: 0.1, w: 0.1, h: 0.1 })).toBeNull();
    expect(cropTransform(cap, { x: Number.NaN, y: 0.1, w: 0.1, h: 0.1 })).toBeNull();
  });
});

describe("outcomeMeta", () => {
  it("returns the known outcomes and a safe fallback for unknown ones", () => {
    expect(outcomeMeta("stuck").label).toBe("Stuck");
    expect(outcomeMeta("slowed").label).toBe("Slowed");
    expect(outcomeMeta("through").label).toBe("Got through");
    expect(outcomeMeta("mystery" as Outcome).label).toBe("Slowed");
  });
});

describe("verdictMeta", () => {
  it("returns the known verdicts and a safe fallback for unknown ones", () => {
    expect(verdictMeta("helped").label).toBe("Helped");
    expect(verdictMeta("no-difference").label).toBe("No clear difference");
    expect(verdictMeta("worse").label).toBe("Made it worse");
    expect(verdictMeta("untested").label).toBe("Not tested yet");
    expect(verdictMeta("unknown" as Verdict).label).toBe("Not tested yet");
  });
});
