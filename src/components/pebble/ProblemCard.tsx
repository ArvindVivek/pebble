"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { Capture } from "@/contracts/run";
import { PebbleAvatar } from "./PebbleAvatar";
import { VerdictBadge } from "./VerdictBadge";
import type { ProblemCardProps } from "./types";

const CROP_W = 132;
const CROP_H = 84;

/** Scale and offset that pin the rect's corner to the crop, or null if the inputs cannot be scaled. */
export function cropTransform(
  cap: { width: number; height: number },
  rect: { x: number; y: number; w: number; h: number },
): { k: number; tx: number; ty: number } | null {
  if (!(cap.width > 0) || !(cap.height > 0) || !(rect.w > 0) || !(rect.h > 0)) return null;
  if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y)) return null;
  const k = Math.min(CROP_W / (rect.w * cap.width), CROP_H / (rect.h * cap.height));
  if (!Number.isFinite(k) || k <= 0) return null;
  return { k, tx: -rect.x * cap.width * k, ty: -rect.y * cap.height * k };
}

/** A capture cropped to the problem area: the rect's corner pinned to the crop. */
function CroppedCapture({ cap, rect }: { cap: Capture; rect: { x: number; y: number; w: number; h: number } }) {
  const crop = cropTransform(cap, rect);
  if (!crop) {
    return <div className="h-[84px] w-[132px] shrink-0 rounded-md border border-dashed border-line" aria-hidden="true" />;
  }
  const { k, tx, ty } = crop;
  return (
    <div className="relative shrink-0 overflow-hidden rounded-md border border-line" style={{ width: CROP_W, height: CROP_H }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={cap.src}
        srcSet={`${cap.src} 1x, ${cap.src2x} 2x`}
        width={cap.width}
        height={cap.height}
        alt=""
        className="absolute left-0 top-0 h-auto max-w-none origin-top-left"
        style={{ transform: `translate(${tx}px, ${ty}px) scale(${k})` }}
        draggable="false"
      />
    </div>
  );
}

/** One horizontal card in the problems strip, sorted by testers affected. */
export function ProblemCard({ finding, screen, testers, verdict, onOpen }: ProblemCardProps) {
  const reduced = useReducedMotion();
  const box = finding.annotations.find((a) => a.kind === "box");
  const who = finding.testerIds.map((id) => testers[id]).filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <motion.button
      type="button"
      onClick={onOpen}
      initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="flex h-[120px] shrink-0 items-center gap-3 rounded-card border border-line bg-surface p-3 text-left shadow-card transition-all duration-[120ms] hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
      aria-label={`Problem ${finding.index}: ${finding.title}`}
    >
      {box && screen ? (
        <CroppedCapture cap={finding.view?.capture ?? screen.capture} rect={box.rect} />
      ) : (
        <div className="h-[84px] w-[132px] shrink-0 rounded-md border border-dashed border-line" aria-hidden="true" />
      )}
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="nums flex items-center gap-2 text-caption text-fg-3">
          <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
            finding.severity === "stuck" ? "bg-stuck/14 text-stuck" : "bg-slowed/14 text-slowed"
          }`}>
            {finding.index}
          </span>
          <span className="uppercase tracking-wider">{finding.severity === "stuck" ? "Stuck" : "Slowed"}</span>
        </span>
        <span className="clamp-2 w-[168px] text-label text-fg">{finding.title}</span>
        <span className="flex items-center gap-1">
          {who.slice(0, 3).map((t) => (
            <span key={t.id} title={t.role} className="rounded-full ring-2 ring-surface">
              <PebbleAvatar seed={t.seed} situations={t.situations} size={20} />
            </span>
          ))}
          <span className="nums pl-1 text-caption text-fg-3">
            {finding.testerIds.length} {finding.severity === "stuck" ? "stuck" : "slowed"}
          </span>
        </span>
      </span>
      {verdict && (
        <span className="self-start">
          <VerdictBadge kind="summary" verdict={verdict.verdict} through={verdict.through} total={verdict.total} cleared={verdict.cleared} />
        </span>
      )}
    </motion.button>
  );
}
