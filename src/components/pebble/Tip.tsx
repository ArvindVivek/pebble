"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { TipProps } from "./types";

/**
 * One-line tooltip on first contact for a term a newcomer would not know.
 * Works on hover and on keyboard focus.
 */
export function Tip({ label, children }: TipProps) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const id = useId();

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        className="inline-flex cursor-help items-center gap-1 text-fg-2 underline decoration-dotted decoration-from-font underline-offset-4 hover:text-fg"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        onClick={(e) => e.preventDefault()}
      >
        {children ?? label}
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            id={id}
            role="tooltip"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[240px] -translate-x-1/2 rounded-chip border border-line bg-raised px-3 py-2 text-caption text-fg shadow-lift"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
