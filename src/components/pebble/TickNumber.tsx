"use client";

import { Fragment } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { TickNumberProps } from "./types";

/**
 * Every count ticks: on change, each changed digit rolls out and the new one
 * rolls in (400ms out-expo). Mono, tabular-nums, so the box never moves.
 * With reduced motion it is a plain fade.
 */
export function TickNumber({ value, suffix }: TickNumberProps) {
  const reduced = useReducedMotion();
  const text = String(value);
  const chars = [...text, ...(suffix ? [suffix] : [])];

  return (
    <span className="nums inline-flex overflow-hidden" aria-label={String(value) + (suffix ?? "")}>
      {chars.map((char, i) => (
        <Fragment key={`${i}-${char}`}>
          <motion.span
            aria-hidden="true"
            className="inline-block"
            initial={reduced ? { opacity: 0 } : { y: "0.9em", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            style={{ display: "inline-block" }}
          >
            {char}
          </motion.span>
        </Fragment>
      ))}
    </span>
  );
}
