"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MousePointer2 } from "lucide-react";
import type { ReactNode } from "react";
import type { Capture } from "@/contracts/run";
import { PebbleAvatar, statusMeta } from "./PebbleAvatar";
import { Skeleton } from "./Skeleton";
import { SITUATIONS } from "./situations";
import { Tip } from "./Tip";
import type { TesterCardProps } from "./types";
import { useDecodedCapture } from "./use-decoded";

/**
 * The browser frame every capture sits in: radius 8, 20px bar, three dots.
 * It keeps the capture's aspect ratio unless `fill` says the parent sizes it.
 */
export function BrowserFrame({ capture, children, className = "", fill = false }: { capture: Capture; children?: ReactNode; className?: string; fill?: boolean }) {
  const aspect = fill ? undefined : `${capture.width} / ${capture.height}`;
  return (
    <div className={`overflow-hidden rounded-lg border border-line bg-canvas ${className}`} style={aspect ? { aspectRatio: aspect } : undefined}>
      <div className="flex h-5 items-center gap-1.5 border-b border-line bg-surface px-2.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="block h-1.5 w-1.5 rounded-full bg-line-strong" aria-hidden="true" />
        ))}
      </div>
      <div className="relative h-[calc(100%-1.25rem)] w-full">{children}</div>
    </div>
  );
}

function StepDots({ step = 0, maxSteps = 0 }: { step?: number; maxSteps?: number }) {
  const total = Math.max(maxSteps, step, 1);
  return (
    <span className="flex items-center gap-1" role="img" aria-label={maxSteps > 0 ? `Step ${step} of ${maxSteps}` : "Not started"}>
      {Array.from({ length: total }, (_, i) => (
        <motion.span
          key={i}
          initial={false}
          animate={{ scale: i === step - 1 ? 1.25 : 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 28 }}
          className={`block h-1.5 w-1.5 rounded-full ${
            i < step ? (i === step - 1 ? "bg-accent" : "bg-fg-3") : "bg-line-strong"
          }`}
        />
      ))}
    </span>
  );
}

function SituationIcons({ situations }: { situations: TesterCardProps["tester"]["situations"] }) {
  return (
    <span className="flex items-center gap-1">
      {situations.map((s) => {
        const meta = SITUATIONS[s];
        if (!meta) return null;
        const Icon = meta.icon;
        return (
          <Tip key={s} label={`Situation: ${meta.label.toLowerCase()} — what limits this tester`}>
            <Icon size={12} strokeWidth={1.75} style={{ color: meta.tint }} aria-hidden="true" />
            <span className="sr-only">{meta.label}</span>
          </Tip>
        );
      })}
    </span>
  );
}

function Pointer({ pointer }: { pointer: { x: number; y: number; clicked: boolean } }) {
  return (
    <motion.span
      initial={false}
      animate={{ left: `${pointer.x * 100}%`, top: `${pointer.y * 100}%` }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
      aria-hidden="true"
    >
      <span className="relative flex h-3 w-3 items-center justify-center">
        <span className="absolute h-3 w-3 rounded-full bg-white shadow-[0_0_0_1.5px_rgba(8,9,10,0.9)]" />
        {pointer.clicked && (
          <motion.span
            initial={{ scale: 0.5, opacity: 0.9 }}
            animate={{ scale: 2.6, opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
            className="absolute h-4 w-4 rounded-full border-2 border-accent"
          />
        )}
      </span>
    </motion.span>
  );
}

const GLOW: Record<string, string> = {
  stuck: "shadow-glow-stuck",
  slowed: "shadow-glow-slowed",
  through: "shadow-glow-through",
};

/** The run grid, cast rail and "who hit it" rows all use this card. */
export function TesterCard({
  tester, status, variant, frame, pointer, thought, quote, step, maxSteps,
  highlighted, dimmed, onHover, onSelect,
}: TesterCardProps) {
  const reduced = useReducedMotion();
  const shown = useDecodedCapture(frame);
  const info = statusMeta(status);
  const StatusIcon = info.icon;

  const handleHover = (over: boolean) => onHover?.(over ? tester.id : null);

  // --- Cast rail row ---
  if (variant === "row") {
    return (
      <div
        onMouseEnter={() => handleHover(true)}
        onMouseLeave={() => handleHover(false)}
        className={`flex items-center gap-3 rounded-chip border px-3 py-2 transition-colors duration-[120ms] ${
          highlighted ? "border-line-strong bg-raised" : "border-transparent"
        } ${dimmed ? "opacity-35" : ""}`}
      >
        <PebbleAvatar seed={tester.seed} situations={tester.situations} size={28} status={status} />
        {/* Role in full on top, status under it, so names stay readable. */}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-label text-fg">{tester.role}</span>
          <span className={`flex items-center gap-1 text-caption ${status === "stuck" ? "text-stuck" : status === "slowed" ? "text-slowed" : status === "through" ? "text-through" : "text-fg-3"}`}>
            <StatusIcon size={14} strokeWidth={1.75} aria-hidden="true" />
            {info.label}
          </span>
        </span>
      </div>
    );
  }

  // --- "Who hit it" quote row ---
  if (variant === "quote") {
    return (
      <div
        onMouseEnter={() => handleHover(true)}
        onMouseLeave={() => handleHover(false)}
        className={`flex items-start gap-3 ${dimmed ? "opacity-35" : ""}`}
      >
        <PebbleAvatar seed={tester.seed} situations={tester.situations} size={28} status={status} />
        <span className="min-w-0 flex-1">
          <span className="block text-label text-fg">{tester.role}</span>
          {quote && <span className="clamp-2 block text-caption text-fg-2">“{quote}”</span>}
        </span>
      </div>
    );
  }

  // --- Live grid card ---
  const isStuck = status === "stuck" || status === "slowed";
  const empty = !shown;

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: dimmed ? 0.35 : 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => handleHover(true)}
      onMouseLeave={() => handleHover(false)}
      className={`flex flex-col gap-2 rounded-card border bg-surface p-3 shadow-card transition-shadow duration-[200ms] ${
        GLOW[status] ?? "border-line"
      } ${highlighted ? "border-line-strong" : ""}`}
    >
      <div className="relative h-[186px]">
        {empty ? (
          <Skeleton className="h-full w-full" />
        ) : shown && (
          <BrowserFrame capture={shown} className="h-full w-full" fill>
            <AnimatePresence initial={false}>
              <motion.div
                key={shown.src}
                initial={reduced ? { opacity: 0 } : { opacity: 0 }}
                animate={{ opacity: status === "left" ? 0.6 : 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0"
              >
                {shown.device === "phone" ? (
                  <div className="flex h-full items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={shown.src} srcSet={`${shown.src} 1x, ${shown.src2x} 2x`}
                      width={shown.width} height={shown.height}
                      alt={`${tester.role}'s current screen`}
                      className="h-full w-auto rounded-[14px] border border-line object-contain"
                      draggable="false"
                    />
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={shown.src} srcSet={`${shown.src} 1x, ${shown.src2x} 2x`}
                    width={shown.width} height={shown.height}
                    alt={`${tester.role}'s current screen`}
                    className="h-full w-full object-cover object-top"
                    draggable="false"
                  />
                )}
              </motion.div>
            </AnimatePresence>
            {pointer && shown.device === "desktop" && <Pointer pointer={pointer} />}
            {isStuck && (
              <span className="annotation-pill absolute right-2 top-2 z-10 rounded-full px-2 py-0.5 text-micro font-semibold uppercase tracking-wider"
                style={{ color: status === "stuck" ? "#FF5D5D" : "#FFB020" }}>
                {info.label}
              </span>
            )}
            {thought && (
              <span className="annotation-pill absolute inset-x-2 bottom-2 z-10 flex items-center gap-1.5 rounded-chip px-2 py-1">
                <MousePointer2 size={11} className="shrink-0 opacity-60" aria-hidden="true" />
                <span className="clamp-1 text-label text-white">{thought}</span>
              </span>
            )}
          </BrowserFrame>
        )}
      </div>

      <div className="flex items-center gap-2">
        <PebbleAvatar seed={tester.seed} situations={tester.situations} size={28} status={status} />
        <span className="clamp-1 min-w-0 flex-1 text-label text-fg" title={tester.role}>{tester.role}</span>
        <SituationIcons situations={tester.situations} />
      </div>
      <div className="flex items-center justify-between">
        <StepDots step={step} maxSteps={maxSteps} />
        {onSelect && (
          <button
            type="button"
            onClick={() => onSelect(tester.id)}
            className="rounded-chip text-caption text-fg-3 hover:text-fg"
          >
            Details
          </button>
        )}
      </div>
    </motion.div>
  );
}
