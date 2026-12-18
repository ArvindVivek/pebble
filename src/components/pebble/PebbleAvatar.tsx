"use client";

import { useId } from "react";
import {
  CircleCheck,
  CircleDashed,
  LoaderCircle,
  OctagonX,
  TriangleAlert,
  Unplug,
  type LucideIcon,
} from "lucide-react";
import type { TesterStatus } from "@/contracts/run";
import { makeSpeckles, makeStone, mixHex } from "./pebble-shape";
import { SITUATIONS } from "./situations";
import type { PebbleAvatarProps } from "./types";

const STATUS: Record<TesterStatus, { color: string; icon: LucideIcon; label: string }> = {
  stuck: { color: "var(--color-stuck)", icon: OctagonX, label: "Stuck" },
  slowed: { color: "var(--color-slowed)", icon: TriangleAlert, label: "Slowed" },
  through: { color: "var(--color-through)", icon: CircleCheck, label: "Got through" },
  running: { color: "var(--color-accent)", icon: LoaderCircle, label: "Running" },
  queued: { color: "var(--color-line-strong)", icon: CircleDashed, label: "Waiting" },
  left: { color: "var(--color-fg-3)", icon: Unplug, label: "Left early" },
};

export function statusMeta(status: TesterStatus) {
  return STATUS[status] ?? STATUS.queued;
}

/**
 * A tester as a stone: seeded shape, a gradient of the first situation's tint,
 * a vein in the second tint, a highlight arc and speckles. With a status, a
 * 2px ring with a 2px gap; running pulses. At 40px and up the status icon
 * shows too.
 */
export function PebbleAvatar({ seed, situations, size, status }: PebbleAvatarProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const stone = makeStone(seed);
  const first = SITUATIONS[situations[0]] ?? SITUATIONS.knows;
  const second = situations[1] ? SITUATIONS[situations[1]] ?? null : null;
  const top = mixHex(first.tintHex, 0.12);
  const bottom = mixHex(first.tintHex, -0.25);
  const speckles = size >= 40 ? makeSpeckles(seed, 2 + (seed.length % 2)) : [];
  const statusInfo = status ? STATUS[status] : null;
  const StatusIcon = statusInfo?.icon;
  const iconSize = size === 64 ? 22 : 15;

  return (
    <span
      className="relative inline-block shrink-0 align-middle"
      style={{ width: size, height: size }}
      role="img"
      aria-label={statusInfo ? `Pebble, ${statusInfo.label}` : "Pebble"}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="block">
        <defs>
          <linearGradient id={`g-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset="1" stopColor={bottom} />
          </linearGradient>
          <clipPath id={`c-${uid}`}>
            <path d={stone.path} transform={stone.transform} />
          </clipPath>
        </defs>
        {statusInfo && (
          <circle
            cx="50" cy="50" r="47" fill="none" stroke={statusInfo.color} strokeWidth="2.5"
            className={status === "running" ? "animate-pulse-live" : undefined}
          />
        )}
        <g>
          <path d={stone.path} transform={stone.transform} fill={`url(#g-${uid})`} />
          <g clipPath={`url(#c-${uid})`}>
            {second && (
              <rect
                x="-10" y="40" width="120" height="17"
                fill={second.tintHex} opacity="0.75"
                transform="rotate(-28 50 50)"
              />
            )}
            <path
              d="M 14 40 A 38 38 0 0 1 40 14"
              stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="7" fill="none" strokeLinecap="round"
            />
            {speckles.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#000000" opacity="0.12" />
            ))}
          </g>
        </g>
      </svg>
      {statusInfo && StatusIcon && size >= 40 && (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full border border-line bg-canvas"
          style={{ width: iconSize + 8, height: iconSize + 8 }}
        >
          <StatusIcon
            size={iconSize}
            strokeWidth={2}
            color={statusInfo.color}
            aria-hidden="true"
            className={status === "running" ? "animate-spin" : undefined}
          />
        </span>
      )}
    </span>
  );
}
