"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Globe, LoaderCircle, RotateCcw, Square } from "lucide-react";
import { PebbleAvatar } from "./PebbleAvatar";
import { Tip } from "./Tip";
import type { RunHeaderProps } from "./types";

const STEPS = [
  { n: 1, label: "Cast", tip: "The testers picked for your app." },
  { n: 2, label: "Run", tip: "The testers using your app, live." },
  { n: 3, label: "Map", tip: "Where the testers went, and where they stopped." },
  { n: 4, label: "Fix", tip: "Try a change and watch the same testers come back." },
];

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** The one line of navigation: wordmark, app chip, the four-step rail, controls. */
export function RunHeader({ appUrl, faviconSrc, step, elapsedMs, mode, connection, onStop, stopping, onBack, onReplay }: RunHeaderProps) {
  const reduced = useReducedMotion();
  let host = appUrl;
  try {
    host = new URL(appUrl).hostname;
  } catch {
    // keep the raw string
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-line bg-surface px-4">
      <Link href="/" className="flex items-center gap-2 rounded-chip focus-visible:outline-offset-4" aria-label="Pebble home">
        <PebbleAvatar seed="pebble" situations={["knows"]} size={28} />
        <span className="text-heading font-semibold tracking-tight">Pebble</span>
      </Link>

      <span className="flex min-w-0 items-center gap-2 rounded-chip border border-line bg-raised px-3 py-1.5">
        {faviconSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={faviconSrc} alt="" width={14} height={14} className="shrink-0 rounded-sm" />
        ) : (
          <Globe size={14} className="shrink-0 text-fg-3" aria-hidden="true" />
        )}
        <span className="nums clamp-1 text-caption text-fg-2">{host}</span>
      </span>

      <nav aria-label="Run steps" className="ml-2 hidden items-center gap-1 md:flex">
        {STEPS.map((s, i) => {
          const active = s.n === step;
          const done = s.n < step;
          return (
            <span key={s.n} className="flex items-center gap-1">
              {i > 0 && <span className="mx-1 h-px w-5 bg-line" aria-hidden="true" />}
              <Tip label={s.tip}>
                <span
                  className={`flex items-center gap-1.5 rounded-chip px-2 py-1 text-label ${
                    active ? "bg-raised text-fg" : done ? "text-fg-2" : "text-fg-3"
                  }`}
                  aria-current={active ? "step" : undefined}
                >
                  <span className={`nums text-caption ${active ? "text-accent" : done ? "text-through" : "text-fg-3"}`}>{s.n}</span>
                  {s.label}
                </span>
              </Tip>
            </span>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        {connection === "reconnecting" && (
          <motion.span
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            role="status"
            className="animate-pulse-live rounded-full bg-slowed/14 px-3 py-1 text-label text-slowed"
          >
            Reconnecting
          </motion.span>
        )}
        {mode === "blocking" && (
          <>
            {elapsedMs !== undefined && (
              <span className="nums text-caption text-fg-2 tabular-nums" aria-label={`Elapsed ${formatElapsed(elapsedMs)}`}>
                {formatElapsed(elapsedMs)}
              </span>
            )}
            <button
              type="button"
              onClick={onStop}
              disabled={stopping}
              aria-live="polite"
              className="flex h-8 items-center gap-2 rounded-chip border border-line-strong bg-raised px-3 text-label text-fg transition-colors duration-[120ms] hover:bg-overlay focus-visible:outline-offset-4 disabled:cursor-default disabled:text-fg-2 disabled:hover:bg-raised"
            >
              {stopping ? (
                <>
                  <LoaderCircle size={14} strokeWidth={2} className="animate-spin" aria-hidden="true" />
                  Stopping, finishing this step
                </>
              ) : (
                <>
                  <Square size={12} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                  Stop
                </>
              )}
            </button>
          </>
        )}
        {mode === "review" && onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex h-8 items-center gap-2 rounded-chip border border-line bg-raised px-3 text-label text-fg-2 transition-colors duration-[120ms] hover:bg-overlay hover:text-fg"
          >
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            Map
          </button>
        )}
        {mode === "review" && onReplay && (
          <button
            type="button"
            onClick={onReplay}
            className="flex h-8 items-center gap-2 rounded-chip border border-line bg-raised px-3 text-label text-fg-2 transition-colors duration-[120ms] hover:bg-overlay hover:text-fg"
          >
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
            Replay
          </button>
        )}
      </div>
    </header>
  );
}
