"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { Edge, Screen, Tester } from "@/contracts/run";
import { edgePath, layoutMap, type NodeLayout } from "./map-layout";
import { ScreenNode } from "./ScreenNode";
import { SITUATIONS } from "./situations";
import type { MapStageProps } from "./types";

const GHOST_MS = 500;

function visitorsFor(screen: Screen, edges: Edge[], testers: Record<string, Tester>): Tester[] {
  const ids = new Set<string>();
  for (const edge of edges) {
    if (edge.to === screen.id) edge.testerIds.forEach((id) => ids.add(id));
    if (edge.from === screen.id) edge.testerIds.forEach((id) => ids.add(id));
  }
  return [...ids].map((id) => testers[id]).filter((t): t is Tester => Boolean(t));
}

/**
 * The map stage: absolutely placed HTML nodes over one SVG layer for lines.
 * Lines are weighted by tester count; a hovered or focused tester redraws
 * their trail in their stone tint and everything else dims to 35%.
 * Each replay (replayKey) remounts the deal: a short ghost pass, then arrival.
 */
export function MapStage(props: MapStageProps) {
  return <Stage key={props.replayKey} {...props} />;
}

function Stage({ screens, edges, testers, findings, highlightTesterId, onOpenFinding, fixedFindingIds = [] }: MapStageProps) {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(1200);
  const [ghost, setGhost] = useState(true);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setStageWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The ghost pass holds half a second, then the real nodes take their slots.
  useEffect(() => {
    const t = window.setTimeout(() => setGhost(false), GHOST_MS);
    return () => window.clearTimeout(t);
  }, []);

  const orderedScreens = useMemo(
    () => [...screens].sort((a, b) => a.depth - b.depth),
    [screens],
  );
  const visitorsByScreen = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const edge of edges) {
      counts[edge.to] = (counts[edge.to] ?? 0) + edge.testerIds.length;
      counts[edge.from] = (counts[edge.from] ?? 0) + edge.testerIds.length;
    }
    return counts;
  }, [edges]);

  const layout = useMemo(
    () => layoutMap(orderedScreens, visitorsByScreen, stageWidth),
    [orderedScreens, visitorsByScreen, stageWidth],
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, NodeLayout>();
    for (const n of layout.nodes) map.set(n.screen.id, n);
    return map;
  }, [layout]);

  const highlightTester = highlightTesterId ? testers[highlightTesterId] : undefined;
  const highlight = highlightTesterId
    ? {
        id: highlightTesterId,
        tint: highlightTester
          ? (SITUATIONS[highlightTester.situations[0]] ?? SITUATIONS.knows).tint
          : "var(--color-accent)",
      }
    : null;

  const edgeIsTrail = (edge: Edge) => Boolean(highlight && edge.testerIds.includes(highlight.id));
  const screenOnTrail = (screenId: string) =>
    !highlight || edges.some((e) => e.testerIds.includes(highlight.id) && (e.from === screenId || e.to === screenId));

  return (
    <div ref={stageRef} className="bg-dots relative h-full w-full overflow-auto">
      <div
        className="relative mx-auto"
        style={{ width: layout.width || "100%", height: layout.height || "100%", minHeight: 240, padding: 24 }}
      >
        {/* Lines — none while the ghost pass holds */}
        {!ghost && (
        <svg
          className="pointer-events-none absolute left-0 top-0 overflow-visible"
          width={Math.max(layout.width, 1)}
          height={Math.max(layout.height, 1)}
          aria-hidden="true"
        >
          {edges.flatMap((edge) => {
            const from = nodeById.get(edge.from);
            const to = nodeById.get(edge.to);
            if (!from || !to) return [];
            const back = to.col <= from.col;
            const trail = edgeIsTrail(edge);
            const width = 1.5 + 0.75 * Math.min(edge.testerIds.length, 8);
            return [
              <motion.path
                key={`${edge.from}-${edge.to}`}
                d={edgePath(from, to)}
                fill="none"
                stroke={trail ? highlight?.tint : "var(--color-line-strong)"}
                strokeWidth={trail ? 2.5 : width}
                strokeDasharray={back ? "6 6" : undefined}
                opacity={highlight ? (trail ? 1 : 0.14) : back ? 0.4 : 0.9}
                initial={reduced || ghost ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: highlight ? (trail ? 1 : 0.14) : back ? 0.4 : 0.9 }}
                transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1], delay: 0.1 + from.col * 0.08 }}
              />,
            ];
          })}
        </svg>
        )}

        {/* Nodes */}
        {layout.nodes.map((node) => {
          const pins = findings
            .filter((f) => f.screenId === node.screen.id)
            .map((f) => ({
              index: f.index,
              severity: f.severity,
              count: f.testerIds.length,
              fixed: fixedFindingIds.includes(f.id),
              onClick: () => onOpenFinding(f.id),
            }));
          return (
            <motion.div
              key={node.screen.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1], delay: ghost ? 0 : node.col * 0.08 }}
              className="absolute"
              style={{ left: node.x, top: node.y }}
            >
              <ScreenNode
                key={`${ghost ? "ghost" : "ready"}-${node.screen.id}`}
                screen={node.screen}
                width={node.width}
                visitors={visitorsFor(node.screen, edges, testers)}
                pins={ghost ? [] : pins}
                state={ghost ? "ghost" : highlight ? (screenOnTrail(node.screen.id) ? "active" : "dimmed") : "ready"}
              />
            </motion.div>
          );
        })}

        {/* Fold: "+N more screens" */}
        {layout.folded.length > 0 && !ghost && (
          <div
            className="absolute flex items-center justify-center rounded-card border border-dashed border-line text-caption text-fg-3"
            style={{
              width: layout.nodeWidth,
              height: 48,
              left: 0,
              top: layout.height + 4,
            }}
          >
            +{layout.folded.length} more {layout.folded.length === 1 ? "screen" : "screens"}
          </div>
        )}
      </div>
    </div>
  );
}
