/**
 * Map layout, one pure function: column is the shortest number of steps from
 * the entry screen (Screen.depth); row order is first-visit time. Node width
 * is the largest of 208/176/144 that fits the stage; column gap 96, row gap 28.
 * At most 12 screens; the least-visited fold into one "+N more screens" node.
 */
import type { Screen } from "@/contracts/run";

export const NODE_WIDTHS = [208, 176, 144] as const;
export type NodeWidth = (typeof NODE_WIDTHS)[number];

export const COLUMN_GAP = 96;
export const ROW_GAP = 28;
export const FOOTER = 34;
export const MAX_NODES = 12;
/** Room around every node so the pins that overhang a node's top-right corner are not clipped by the stage's scroll box. */
export const MARGIN = 24;

export interface NodeLayout {
  screen: Screen;
  col: number;
  row: number;
  x: number;
  y: number;
  width: NodeWidth;
  height: number;
}

export interface MapLayout {
  nodes: NodeLayout[];
  /** Screens folded out of the map, shown as "+N more screens". */
  folded: Screen[];
  width: number;
  height: number;
  nodeWidth: NodeWidth;
}

export function nodeHeight(width: number): number {
  return Math.round((width * 10) / 16) + FOOTER;
}

export function layoutMap(
  screens: Screen[],          // in first-visit order
  visitorsByScreen: Record<string, number>,
  stageWidth: number,
): MapLayout {
  if (screens.length === 0) return { nodes: [], folded: [], width: 0, height: 0, nodeWidth: 176 };

  const kept = [...screens];
  const folded: Screen[] = [];
  if (kept.length > MAX_NODES) {
    const byVisits = [...kept].sort(
      (a, b) => (visitorsByScreen[a.id] ?? 0) - (visitorsByScreen[b.id] ?? 0),
    );
    const drop = new Set(byVisits.slice(0, kept.length - MAX_NODES).map((s) => s.id));
    for (let i = kept.length - 1; i >= 0; i--) {
      if (drop.has(kept[i].id)) {
        folded.push(kept[i]);
        kept.splice(i, 1);
      }
    }
  }

  const columns = Math.max(...kept.map((s) => s.depth), 0) + 1;
  const nodeWidth = NODE_WIDTHS.find(
    (w) => columns * w + (columns - 1) * COLUMN_GAP + 2 * MARGIN <= stageWidth,
  ) ?? 144;

  const byCol = new Map<number, Screen[]>();
  for (const screen of kept) {
    const list = byCol.get(screen.depth) ?? [];
    list.push(screen);
    byCol.set(screen.depth, list);
  }

  const h = nodeHeight(nodeWidth);
  const nodes: NodeLayout[] = [];
  for (const [col, columnScreens] of [...byCol.entries()].sort((a, b) => a[0] - b[0])) {
    columnScreens.forEach((screen, row) => {
      nodes.push({
        screen,
        col,
        row,
        x: MARGIN + col * (nodeWidth + COLUMN_GAP),
        y: MARGIN + row * (h + ROW_GAP),
        width: nodeWidth,
        height: h,
      });
    });
  }

  const rows = Math.max(...nodes.map((n) => n.row), 0) + 1;
  const width = columns * nodeWidth + (columns - 1) * COLUMN_GAP + 2 * MARGIN;
  const height = rows * h + (rows - 1) * ROW_GAP + 2 * MARGIN;
  return { nodes, folded, width, height, nodeWidth };
}

/** Cubic curve from the right edge of one node to the left edge of another. */
export function edgePath(from: NodeLayout, to: NodeLayout): string {
  const yFrom = from.y + (from.width * 10) / 16 / 2;
  const yTo = to.y + (to.width * 10) / 16 / 2;
  const x1 = from.x + from.width;
  const x2 = to.x;
  const mid = x1 + (x2 - x1) / 2;
  return `M ${x1} ${yFrom} C ${mid} ${yFrom}, ${mid} ${yTo}, ${x2} ${yTo}`;
}
