"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronsLeftRight, Lightbulb, TriangleAlert } from "lucide-react";
import { AnnotationLayer } from "./AnnotationLayer";
import { BrowserFrame } from "./TesterCard";
import { Skeleton } from "./Skeleton";
import { useDecodedCapture } from "./use-decoded";
import type { FixCompareProps } from "./types";

const WIPE_MS = 900;
const smooth = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

/** New wipe position for a key press, or null when the key is not a slider key. */
export function sliderKeyPosition(key: string, position: number): number | null {
  const step = key === "ArrowLeft" || key === "ArrowDown" ? -0.05 : key === "ArrowRight" || key === "ArrowUp" ? 0.05 : 0;
  if (step !== 0) return Math.min(Math.max(position + step, 0), 1);
  if (key === "Home") return 0;
  if (key === "End") return 1;
  return null;
}

/** Wipe position (0-1) for a pointer at clientX over a frame, or null if the frame has no width. */
export function positionFromClientX(clientX: number, left: number, width: number): number | null {
  if (!Number.isFinite(width) || width <= 0) return null;
  const p = Math.min(Math.max((clientX - left) / width, 0), 1);
  return Math.round(p * 100) / 100;
}

/**
 * The before and after wipe. Before is the whole capture until a fix exists;
 * when the after capture lands it wipes in from the right and rests at 50%.
 * The handle is a real slider: arrow keys move 5%.
 */
export function FixCompare({
  before, beforeAnnotations, after, afterAnnotations, testers, state, position, onPositionChange, autoWipe,
}: FixCompareProps) {
  const reduced = useReducedMotion();
  const shownAfter = useDecodedCapture(after);
  const frameRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const wiped = useRef(false);
  const positionRef = useRef(position);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  // autoWipe: play the wipe once when the after capture arrives.
  useEffect(() => {
    if (!autoWipe || !shownAfter || wiped.current) return;
    wiped.current = true;
    if (reduced) {
      onPositionChange(0.5);
      return;
    }
    const start = performance.now();
    const from = positionRef.current < 1 ? positionRef.current : 1;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min((now - start) / WIPE_MS, 1);
      onPositionChange(from + (0.5 - from) * smooth(t));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoWipe, shownAfter, onPositionChange, reduced]);

  const setFromClientX = (clientX: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const next = positionFromClientX(clientX, rect.left, rect.width);
    if (next !== null) onPositionChange(next);
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const next = sliderKeyPosition(e.key, position);
    if (next !== null) {
      e.preventDefault();
      onPositionChange(next);
    }
  };

  const showAfterHalf = state === "applying" || (state === "ready" && Boolean(shownAfter));
  const clip = `inset(0 0 0 ${position * 100}%)`;

  return (
    <div className="relative">
      {/* A phone frame shown full width would be taller than the screen. */}
      <BrowserFrame capture={before} className={before.device === "phone" ? "mx-auto w-full max-w-[360px]" : ""}>
        <div ref={frameRef} className="absolute inset-0 select-none">
          {/* Before */}
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${showAfterHalf ? `${(1 - position) * 100}%` : "0"} 0 0)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={before.src} srcSet={`${before.src} 1x, ${before.src2x} 2x`}
              width={before.width} height={before.height}
              alt="The captured screen before the fix"
              className="h-full w-full object-cover object-top"
              draggable="false"
            />
            {state !== "loading" && (
              <AnnotationLayer capture={before} annotations={beforeAnnotations} testers={testers} tone="problem" spotlight />
            )}
          </div>

          {/* After */}
          {showAfterHalf && (
            <motion.div
              className="absolute inset-0"
              style={{ clipPath: clip }}
              initial={false}
              animate={{ opacity: 1 }}
            >
              {shownAfter && state === "ready" ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={shownAfter.src} srcSet={`${shownAfter.src} 1x, ${shownAfter.src2x} 2x`}
                    width={shownAfter.width} height={shownAfter.height}
                    alt="The same screen with the fix applied"
                    className="h-full w-full object-cover object-top"
                    draggable="false"
                  />
                  <AnnotationLayer
                    capture={shownAfter}
                    annotations={afterAnnotations ?? []}
                    testers={testers}
                    tone="fixed"
                  />
                </>
              ) : (
                <div className="absolute inset-0 p-1">
                  <Skeleton className="h-full w-full rounded-md" />
                </div>
              )}
            </motion.div>
          )}

          {/* Tags */}
          <span className="annotation-pill absolute left-3 top-3 z-20 rounded-full px-2.5 py-1 text-micro font-semibold uppercase tracking-wider text-white">
            {state === "applying" || state === "ready" ? "Before" : "Captured"}
          </span>
          {showAfterHalf && (
            <span className="annotation-pill absolute right-3 top-3 z-20 rounded-full px-2.5 py-1 text-micro font-semibold uppercase tracking-wider text-white">
              After
            </span>
          )}
          {state === "untestable" && (
            <span className="annotation-pill absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-label text-white">
              <Lightbulb size={14} aria-hidden="true" />
              Idea, not tested
            </span>
          )}
          {state === "error" && (
            <span className="annotation-pill absolute bottom-3 left-1/2 z-20 flex max-w-[86%] -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-label text-white">
              <TriangleAlert size={14} style={{ color: "var(--color-slowed)" }} aria-hidden="true" />
              We could not try this change on a copy. The suggestion still stands.
            </span>
          )}

          {/* The wipe handle */}
          {showAfterHalf && (
            <>
              <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-white/90" style={{ left: `${position * 100}%` }} aria-hidden="true" />
              <div
                role="slider"
                tabIndex={0}
                aria-label="Before and after wipe"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(position * 100)}
                aria-valuetext={`${Math.round(position * 100)}% before`}
                onKeyDown={onKeyDown}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDragging(true);
                  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                }}
                onPointerMove={(e) => dragging && setFromClientX(e.clientX)}
                onPointerUp={() => setDragging(false)}
                onPointerCancel={() => setDragging(false)}
                onLostPointerCapture={() => setDragging(false)}
                className="absolute top-1/2 z-30 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-col-resize items-center justify-center rounded-full border border-line-strong bg-raised text-fg shadow-lift transition-transform duration-[120ms] hover:scale-110"
                style={{ left: `${position * 100}%` }}
              >
                <ChevronsLeftRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </div>
            </>
          )}
        </div>
      </BrowserFrame>
    </div>
  );
}
