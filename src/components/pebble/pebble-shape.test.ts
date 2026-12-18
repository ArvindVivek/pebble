import { describe, expect, it } from "vitest";
import { hashSeed, makeRng, makeSpeckles, makeStone, mixHex } from "./pebble-shape";

describe("hashSeed", () => {
  it("is deterministic, unsigned and seed-sensitive", () => {
    expect(hashSeed("parent")).toBe(hashSeed("parent"));
    expect(hashSeed("parent")).not.toBe(hashSeed("student"));
    for (const seed of ["", "a", "parent", "very-long-seed-with-ünicode"]) {
      const h = hashSeed(seed);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(0xffffffff);
    }
  });
});

describe("makeRng", () => {
  it("produces the same sequence for the same seed, all in [0, 1)", () => {
    const a = makeRng("parent");
    const b = makeRng("parent");
    const c = makeRng("student");
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    const seqC = Array.from({ length: 20 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const n of seqA) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });
});

describe("makeStone", () => {
  it("draws a closed 7-segment curve that is stable per seed", () => {
    const stone = makeStone("parent");
    expect(stone).toEqual(makeStone("parent"));
    expect(stone).not.toEqual(makeStone("student"));
    expect(stone.path.startsWith("M ")).toBe(true);
    expect(stone.path.endsWith(" Z")).toBe(true);
    expect(stone.path.match(/ C /g)).toHaveLength(7);
    const numbers = stone.path.match(/-?\d+(\.\d+)?/g) ?? [];
    expect(numbers.length).toBe(2 + 7 * 6);
    for (const n of numbers) expect(Number.isFinite(Number(n))).toBe(true);
  });

  it("builds a rotate/scale transform around the centre of the box", () => {
    const { transform } = makeStone("parent");
    expect(transform).toMatch(/^rotate\(-?\d+(\.\d+)? 50 50\) translate\(50 50\) scale\(\d+\.\d{3} \d+(\.\d+)?\) translate\(-50 -50\)$/);
  });
});

describe("mixHex", () => {
  it("mixes toward white and black and leaves the colour unchanged at zero", () => {
    expect(mixHex("#8fc7f2", 0)).toBe("#8fc7f2");
    expect(mixHex("#000000", 1)).toBe("#ffffff");
    expect(mixHex("#ffffff", -1)).toBe("#000000");
    const lighter = mixHex("#8fc7f2", 0.12);
    const darker = mixHex("#8fc7f2", -0.25);
    expect(lighter).toMatch(/^#[0-9a-f]{6}$/);
    expect(darker).toMatch(/^#[0-9a-f]{6}$/);
    expect(parseInt(lighter.slice(1, 3), 16)).toBeGreaterThan(0x8f);
    expect(parseInt(darker.slice(1, 3), 16)).toBeLessThan(0x8f);
  });
});

describe("makeSpeckles", () => {
  it("returns the requested count of stable, in-box speckles", () => {
    const speckles = makeSpeckles("parent", 3);
    expect(speckles).toEqual(makeSpeckles("parent", 3));
    expect(speckles).toHaveLength(3);
    for (const s of speckles) {
      expect(s.x).toBeGreaterThanOrEqual(30);
      expect(s.x).toBeLessThanOrEqual(70);
      expect(s.y).toBeGreaterThanOrEqual(30);
      expect(s.y).toBeLessThanOrEqual(70);
      expect(s.r).toBeGreaterThanOrEqual(1.5);
      expect(s.r).toBeLessThanOrEqual(3.5);
    }
  });
});
