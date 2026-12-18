"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleCheck, OctagonX, TriangleAlert } from "lucide-react";
import type { Outcome, Verdict } from "@/contracts/run";
import { TickNumber } from "./TickNumber";
import type { VerdictBadgeProps } from "./types";

const OUTCOME: Record<Outcome, { color: string; bg: string; icon: typeof CircleCheck; label: string }> = {
  stuck: { color: "text-stuck", bg: "bg-stuck/14", icon: OctagonX, label: "Stuck" },
  slowed: { color: "text-slowed", bg: "bg-slowed/14", icon: TriangleAlert, label: "Slowed" },
  through: { color: "text-through", bg: "bg-through/14", icon: CircleCheck, label: "Got through" },
};

const VERDICT: Record<Verdict, { className: string; label: string }> = {
  helped: { className: "bg-through/14 text-through", label: "Helped" },
  "no-difference": { className: "bg-raised text-fg-2", label: "No clear difference" },
  worse: { className: "bg-stuck/14 text-stuck", label: "Made it worse" },
  untested: { className: "bg-raised text-fg-2", label: "Not tested yet" },
};

/** One tester's verdict pebble: flips from the old outcome to the new one. */
const CLEARED = { color: "text-through", bg: "bg-through/14", icon: CircleCheck, label: "No longer hit it" };

/** Safe lookups for outcomes and verdicts from event payloads that are not runtime-validated. */
export function outcomeMeta(outcome: Outcome) {
  return (OUTCOME as Record<string, (typeof OUTCOME)[Outcome] | undefined>)[outcome] ?? OUTCOME.slowed;
}

export function verdictMeta(verdict: Verdict) {
  return (VERDICT as Record<string, (typeof VERDICT)[Verdict] | undefined>)[verdict] ?? VERDICT.untested;
}

export function TesterVerdict({ before, after, cleared }: { before: Outcome; after?: Outcome; cleared?: boolean }) {
  const reduced = useReducedMotion();
  const state = after ? (cleared === true ? CLEARED : outcomeMeta(after)) : outcomeMeta(before);
  const Icon = state.icon;

  return (
    <span className="relative inline-flex h-7 w-7 items-center justify-center" role="img" aria-label={state.label} title={state.label}>
      {!after && <span className="absolute inset-0 animate-shimmer rounded-full border border-dashed border-line" aria-hidden="true" />}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={after ?? "pending"}
          initial={reduced ? { opacity: 0 } : { rotateX: -90, opacity: 0 }}
          animate={{ rotateX: 0, opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { rotateX: 90, opacity: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 28 }}
          className={`flex h-7 w-7 items-center justify-center rounded-full ${state.bg} ${state.color}`}
        >
          <Icon size={15} strokeWidth={2} aria-hidden="true" />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** The summary strip: verdict pill plus "3 of 4 got through", ticking. */
export function VerdictBadge(props: VerdictBadgeProps) {
  if (props.kind === "tester") {
    return <TesterVerdict before={props.before} after={props.after} cleared={props.cleared} />;
  }
  const { verdict, through, total, cleared } = props;
  const v = verdictMeta(verdict);
  return (
    <span className="flex items-center gap-3">
      <span className={`whitespace-nowrap rounded-full px-3 py-1 text-label font-semibold ${v.className}`}>{v.label}</span>
      <span className="whitespace-nowrap text-body text-fg-2">
        {cleared !== undefined ? (
          <>
            <TickNumber value={cleared} /> of <TickNumber value={total} /> no longer hit it
          </>
        ) : (
          <>
            <TickNumber value={through} /> of <TickNumber value={total} /> got through
          </>
        )}
      </span>
    </span>
  );
}
