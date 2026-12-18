"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { CSSProperties } from "react";
import { PebbleAvatar } from "./PebbleAvatar";
import type { AnnotationLayerProps } from "./types";

const STATUS_COLOR = {
  problem: "var(--color-stuck)",
  fixed: "var(--color-through)",
} as const;

/**
 * Absolutely fills its capture. Boxes are 2px outlines in the status color
 * with a numbered tag; taps are rings with a cross; notes are quotes on
 * annotation pills with the tester's pebble. With spotlight, everything
 * outside the active box dims to 35%.
 */
export function AnnotationLayer({ capture, annotations, testers, tone, activeId, spotlight, onSelect }: AnnotationLayerProps) {
  const reduced = useReducedMotion();
  const color = STATUS_COLOR[tone];
  const boxes = annotations.filter((a) => a.kind === "box");
  const activeBox = boxes.find((b) => b.id === activeId) ?? boxes[0];
  const w = capture.width;
  const h = capture.height;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {spotlight && activeBox && (
        <div className="absolute inset-0 bg-[#08090A] opacity-35" aria-hidden="true"
          style={{ clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${activeBox.rect.x * 100}% ${activeBox.rect.y * 100}%, ${activeBox.rect.x * 100}% ${(activeBox.rect.y + activeBox.rect.h) * 100}%, ${(activeBox.rect.x + activeBox.rect.w) * 100}% ${(activeBox.rect.y + activeBox.rect.h) * 100}%, ${(activeBox.rect.x + activeBox.rect.w) * 100}% ${activeBox.rect.y * 100}%, ${activeBox.rect.x * 100}% ${activeBox.rect.y * 100}%)` }}
        />
      )}

      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden="true">
        {boxes.map((a) => (
          <motion.rect
            key={a.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 28 }}
            x={a.rect.x * w} y={a.rect.y * h} width={a.rect.w * w} height={a.rect.h * h}
            fill="none" stroke={color} strokeWidth={Math.max(2, (w / 640) * 2)} rx={Math.max(4, (w / 1280) * 6)}
            style={{ transformOrigin: `${(a.rect.x + a.rect.w / 2) * 100}% ${(a.rect.y + a.rect.h / 2) * 100}%` }}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {annotations.filter((a) => a.kind === "tap").map((a) => {
          const cx = a.rect.x * w;
          const cy = a.rect.y * h;
          const r = 14;
          return (
            <motion.g key={a.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 28 }}
              style={{ transformOrigin: `${a.rect.x * 100}% ${a.rect.y * 100}%` }}
            >
              <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
              <path d={`M ${cx - 5} ${cy - 5} L ${cx + 5} ${cy + 5} M ${cx + 5} ${cy - 5} L ${cx - 5} ${cy + 5}`} stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </motion.g>
          );
        })}
      </svg>

      {boxes.map((a) => {
        const tag = a.index !== undefined ? String(a.index) : tone === "fixed" ? "Changed" : null;
        if (tag === null) return null;
        return (
          <span
            key={`${a.id}-tag`}
            className={`annotation-pill absolute flex items-center justify-center rounded-chip px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white ${a.index === undefined ? "font-sans" : "nums"}`}
            style={{
              left: `calc(${a.rect.x * 100}% - 1px)`,
              top: `calc(${a.rect.y * 100}% - 22px)`,
              ...(a.index === undefined ? { color: "var(--color-through)" } : {}),
            }}
          >
            {tag}
          </span>
        );
      })}

      <AnimatePresence>
        {annotations.filter((a) => a.kind === "note").map((a) => {
          const tester = a.testerId ? testers[a.testerId] : undefined;
          const box = boxes.find((b) => b.id === activeId) ?? boxes[0];
          const toRight = box ? box.rect.x + box.rect.w < 0.6 : a.rect.x < 0.5;
          const nearTop = a.rect.y < 0.22;
          const style: CSSProperties = {
            left: toRight ? `${(a.rect.x) * 100}%` : undefined,
            right: toRight ? undefined : `${(1 - a.rect.x - a.rect.w) * 100}%`,
            top: nearTop ? `calc(${(a.rect.y + a.rect.h) * 100}% + 8px)` : undefined,
            bottom: nearTop ? undefined : `calc(${(1 - a.rect.y) * 100}% + 8px)`,
            maxWidth: "46%",
          };
          return (
            <motion.span
              key={a.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 28, delay: 0.12 }}
              className="annotation-pill pointer-events-auto absolute flex max-w-[46%] items-center gap-2 rounded-chip px-2.5 py-1.5 shadow-lift"
              style={style}
            >
              {tester && <PebbleAvatar seed={tester.seed} situations={tester.situations} size={20} />}
              <span className="clamp-2 text-label text-white">{a.text}</span>
              {onSelect && tester && (
                <button type="button" className="sr-only" onClick={() => onSelect(a.id)}>Select note</button>
              )}
            </motion.span>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
