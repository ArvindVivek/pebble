"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import type { FindingPinProps } from "./types";

/**
 * A numbered problem pin. Drops with a spring; turns through-green with a
 * check once the fix has been verified.
 */
export function FindingPin({ index, severity, count, fixed, size = "md", selected, onClick }: FindingPinProps) {
  const reduced = useReducedMotion();
  const dimension = size === "sm" ? 22 : 28;
  const label = `Problem ${index}: ${count} ${severity === "stuck" ? "stuck" : "slowed"}`;

  return (
    <motion.button
      type="button"
      aria-label={label + (fixed ? ", fixed" : "")}
      title={label}
      initial={reduced ? { opacity: 0 } : { y: -14, scale: 0.6, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 500, damping: 28 }}
      onClick={onClick}
      className={`nums flex items-center justify-center rounded-full border font-mono font-semibold tabular-nums transition-shadow duration-[120ms] ${
        selected ? "shadow-glow-accent" : ""
      } ${
        fixed
          ? "border-through/60 bg-through text-canvas"
          : severity === "stuck"
            ? "border-stuck/60 bg-stuck text-canvas"
            : "border-slowed/60 bg-slowed text-canvas"
      } hover:scale-110`}
      style={{ width: dimension, height: dimension, fontSize: size === "sm" ? 11 : 13 }}
    >
      {fixed ? <Check size={size === "sm" ? 13 : 15} strokeWidth={2.5} aria-hidden="true" /> : index}
    </motion.button>
  );
}
