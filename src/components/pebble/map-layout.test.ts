import { describe, expect, it } from "vitest";
import type { Screen } from "@/contracts/run";
import { edgePath, FOOTER, layoutMap, MARGIN, MAX_NODES, nodeHeight } from "./map-layout";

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

  it("picks a node width that fits the stage including the side margins", () => {
    const screens = [screen("a", 0), screen("b", 1), screen("c", 2), screen("d", 3)];
    // 4 x 208 + 3 x 96 = 1120 would fit without margins, but the layout
    // adds MARGIN on both sides, so 176 is the largest width that fits 1120.
    const layout = layoutMap(screens, { a: 1, b: 1, c: 1, d: 1 }, 1120);
    expect(layout.nodeWidth).toBe(176);
    expect(layout.width).toBeLessThanOrEqual(1120);
  });

  it("folds the least-visited screens past the cap", () => {
    const screens = Array.from({ length: 14 }, (_, i) => screen(`s${i}`, i % 4));
    const visitors = Object.fromEntries(
      screens.map((s, i) => [s.id, i === 2 || i === 9 ? 1 : 5]),
    );
    const layout = layoutMap(screens, visitors, 1200);
    expect(layout.nodes).toHaveLength(MAX_NODES);
    expect(layout.folded.map((s) => s.id).sort()).toEqual(["s2", "s9"]);
    const keptIds = new Set(layout.nodes.map((n) => n.screen.id));
    expect(keptIds.has("s2")).toBe(false);
    expect(keptIds.has("s9")).toBe(false);
    expect(keptIds.size).toBe(MAX_NODES);
  });

  it("returns an empty layout for no screens", () => {
    expect(layoutMap([], {}, 1200)).toEqual({
      nodes: [],
      folded: [],
      width: 0,
      height: 0,
      nodeWidth: 176,
    });
  });

  it("measures node height as the 16:10 thumbnail plus the footer", () => {
    expect(nodeHeight(208)).toBe(130 + FOOTER);
    expect(nodeHeight(144)).toBe(90 + FOOTER);
  });

  it("draws edges from the right edge of one node to the left edge of the next", () => {
    const layout = layoutMap([screen("a", 0), screen("b", 1)], { a: 1, b: 1 }, 1200);
    const from = layout.nodes.find((n) => n.screen.id === "a")!;
    const to = layout.nodes.find((n) => n.screen.id === "b")!;
    const d = edgePath(from, to);
    const yFrom = from.y + (from.width * 10) / 16 / 2;
    const yTo = to.y + (to.width * 10) / 16 / 2;
    expect(d).toBe(
      `M ${from.x + from.width} ${yFrom} C ${(from.x + from.width + to.x) / 2} ${yFrom}, ${(from.x + from.width + to.x) / 2} ${yTo}, ${to.x} ${yTo}`,
    );
  });
});
