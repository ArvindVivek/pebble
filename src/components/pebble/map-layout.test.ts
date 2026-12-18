import { describe, expect, it } from "vitest";
import type { Screen } from "@/contracts/run";
import { layoutMap, MARGIN } from "./map-layout";

const screen = (id: string, depth: number): Screen => ({
  id,
  title: id,
  path: `/${id}`,
  depth,
  capture: { src: `/${id}.png`, src2x: `/${id}@2x.png`, width: 1280, height: 800, device: "desktop" },
});

describe("layoutMap", () => {
  it("keeps every node inside the stage with room for the pins", () => {
    const screens = [screen("a", 0), screen("b", 1), screen("c", 1), screen("d", 2)];
    const layout = layoutMap(screens, { a: 3, b: 2, c: 1, d: 1 }, 1200);
    expect(layout.nodes).toHaveLength(4);
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(MARGIN);
      expect(node.y).toBeGreaterThanOrEqual(MARGIN);
      expect(node.x + node.width).toBeLessThanOrEqual(layout.width - MARGIN);
      expect(node.y + node.height).toBeLessThanOrEqual(layout.height - MARGIN);
    }
  });
});
