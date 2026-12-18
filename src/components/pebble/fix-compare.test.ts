import { describe, expect, it } from "vitest";
import { positionFromClientX, sliderKeyPosition } from "./FixCompare";

describe("sliderKeyPosition", () => {
  it("moves 5% with the arrow keys and clamps at the ends", () => {
    expect(sliderKeyPosition("ArrowRight", 0.5)).toBeCloseTo(0.55);
    expect(sliderKeyPosition("ArrowUp", 0.5)).toBeCloseTo(0.55);
    expect(sliderKeyPosition("ArrowLeft", 0.5)).toBeCloseTo(0.45);
    expect(sliderKeyPosition("ArrowDown", 0.5)).toBeCloseTo(0.45);
    expect(sliderKeyPosition("ArrowRight", 1)).toBe(1);
    expect(sliderKeyPosition("ArrowLeft", 0)).toBe(0);
  });

  it("Home goes to the minimum and End to the maximum", () => {
    expect(sliderKeyPosition("Home", 0.7)).toBe(0);
    expect(sliderKeyPosition("End", 0.3)).toBe(1);
  });

  it("returns null for keys that are not slider keys", () => {
    expect(sliderKeyPosition("Enter", 0.5)).toBeNull();
    expect(sliderKeyPosition("a", 0.5)).toBeNull();
  });
});

describe("positionFromClientX", () => {
  it("maps a pointer over the frame to a rounded 0-1 position", () => {
    expect(positionFromClientX(150, 100, 200)).toBe(0.25);
    expect(positionFromClientX(250, 100, 200)).toBe(0.75);
    expect(positionFromClientX(133, 100, 200)).toBe(0.17);
  });

  it("clamps pointers outside the frame", () => {
    expect(positionFromClientX(0, 100, 200)).toBe(0);
    expect(positionFromClientX(999, 100, 200)).toBe(1);
  });

  it("returns null for a frame with no width", () => {
    expect(positionFromClientX(150, 100, 0)).toBeNull();
    expect(positionFromClientX(150, 100, -20)).toBeNull();
    expect(positionFromClientX(150, 100, Number.NaN)).toBeNull();
  });
});
