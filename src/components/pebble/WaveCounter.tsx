"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleDashed } from "lucide-react";
import { TickNumber } from "./TickNumber";
import { Tip } from "./Tip";
import type { WaveCounterProps } from "./types";

function Stat({ label, value, tip, suffix }: { label: string; value: number | string; tip?: string; suffix?: string }) {
  const body = (
    <span className="flex flex-col gap-0.5">
      <span className="text-micro uppercase text-fg-3">{label}</span>
      <span className="text-title font-semibold leading-none text-fg">
        {typeof value === "number" ? <TickNumber value={value} suffix={suffix} /> : value}
      </span>
    </span>
  );
  return tip ? <Tip label={tip}>{body}</Tip> : body;
}

/**
 * The run's counters: wave pips, testers, screens, problems, the hidden
 * estimate. Every number rolls; the wave note holds for three seconds.
 */
export function WaveCounter({
  wave, wavesDone, testers, screens, problems, newThisWave, hiddenEstimate, state, stopReason,
}: WaveCounterProps) {
  const reduced = useReducedMotion();
  const pips = Math.max(wave, wavesDone, 1);

  return (
    <div className="flex min-h-[52px] flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-surface px-4 py-2">
      <Tip label="A group of testers sent in together.">
        <span className="flex items-center gap-2">
          <span className="text-micro uppercase text-fg-3">
            {state === "casting" ? "Casting" : `Wave ${wave}`}
          </span>
          <span className="flex items-center gap-1" role="img" aria-label={`Wave ${wave} of ${pips}`}>
            {Array.from({ length: pips }, (_, i) => (
              <motion.span
                key={i}
                initial={false}
                animate={{ scale: i < wave ? 1 : 0.7 }}
                transition={{ type: "spring", stiffness: 500, damping: 28 }}
                className={`block h-1.5 w-4 rounded-full ${i < wave ? "bg-accent" : "bg-line-strong"}`}
              />
            ))}
          </span>
        </span>
      </Tip>

      {state === "casting" ? (
        <span className="flex items-center gap-2 text-body text-fg-2">
          <CircleDashed size={16} strokeWidth={1.75} className="animate-spin text-accent" aria-hidden="true" />
          Picking the cast…
        </span>
      ) : (
        <>
          <Stat label="Testers" value={testers} />
          <Stat label="Screens" value={screens} />
          <Stat label="Problems" value={problems} tip="A place where a tester got stuck or slowed down." />
          <Stat
            label="Likely still hidden"
            value={hiddenEstimate === null ? "—" : hiddenEstimate}
            suffix={hiddenEstimate === null ? undefined : "+"}
            tip="Our low estimate of problems no tester has hit yet."
          />
        </>
      )}

      <AnimatePresence>
        {state === "running" && newThisWave > 0 && (
          <motion.span
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-label text-fg-2"
          >
            Wave {wave} found {newThisWave} new {newThisWave === 1 ? "problem" : "problems"}.
          </motion.span>
        )}
        {state === "stopped" && stopReason && (
          <motion.span
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-chip bg-through/14 px-3 py-1 text-label text-through"
          >
            {stopReason}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
