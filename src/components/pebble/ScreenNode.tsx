"use client";

import { motion, useReducedMotion } from "framer-motion";
import { PebbleAvatar } from "./PebbleAvatar";
import { FindingPin } from "./FindingPin";
import { Skeleton } from "./Skeleton";
import type { ScreenNodeProps } from "./types";

/**
 * A screen on the map: a capture thumbnail (16:10) plus a 34px footer with
 * title and visitor pebbles. Also the 96px step-strip variant on the fix view.
 */
export function ScreenNode({ screen, width, visitors, pins, state, onOpen }: ScreenNodeProps) {
  const reduced = useReducedMotion();
  const thumbHeight = Math.round((width * 10) / 16);
  const interactive = Boolean(onOpen) && state !== "ghost";

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
      animate={{
        opacity: state === "dimmed" ? 0.35 : 1,
        y: 0,
        scale: 1,
      }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="relative"
      style={{ width }}
    >
      {state === "ghost" ? (
        <>
          <div style={{ aspectRatio: "16 / 10", height: thumbHeight }}>
            <Skeleton className="h-full w-full rounded-card" />
          </div>
          {width > 96 && (
            <div className="mt-2 h-[34px]">
              <Skeleton className="h-3 w-2/3 rounded-chip" />
            </div>
          )}
        </>
      ) : (
        <div
          role={interactive ? "button" : undefined}
          tabIndex={interactive ? 0 : undefined}
          onClick={interactive ? () => onOpen?.(screen.id) : undefined}
          onKeyDown={
            interactive
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen?.(screen.id);
                  }
                }
              : undefined
          }
          aria-label={interactive ? `Open ${screen.title}` : undefined}
          className={`block overflow-hidden rounded-card border bg-surface shadow-card transition-all duration-[120ms] ${
            state === "active" ? "border-line-strong shadow-lift" : "border-line"
          } ${interactive ? "cursor-pointer hover:border-line-strong hover:shadow-lift" : ""}`}
        >
          <div className="relative" style={{ aspectRatio: "16 / 10", height: thumbHeight }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={screen.capture.src}
              srcSet={`${screen.capture.src} 1x, ${screen.capture.src2x} 2x`}
              width={screen.capture.width}
              height={screen.capture.height}
              alt={width > 96 ? "" : screen.title}
              className="h-full w-full object-cover object-top"
              draggable="false"
            />
          </div>
          {width > 96 && (
            <div className="flex h-[34px] items-center gap-2 border-t border-line px-2.5">
              <span className="clamp-1 min-w-0 flex-1 text-caption text-fg">{screen.title}</span>
              <span className="flex items-center -space-x-1">
                {visitors.slice(0, 3).map((v) => (
                  <span key={v.id} title={v.role} className="rounded-full ring-2 ring-surface">
                    <PebbleAvatar seed={v.seed} situations={v.situations} size={20} />
                  </span>
                ))}
                {visitors.length > 3 && (
                  <span className="nums pl-2 text-caption text-fg-3">+{visitors.length - 3}</span>
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {state !== "ghost" && pins.length > 0 && (
        <div className="absolute -right-2 -top-2 z-10 flex flex-col items-end gap-1">
          {pins.map((pin) => (
            <FindingPin key={pin.index} {...pin} size={width === 96 ? "sm" : "md"} />
          ))}
        </div>
      )}
    </motion.div>
  );
}
