import type { SkeletonProps } from "./types";

/**
 * A slot that exists in its final place before data lands. Dashed outline,
 * shimmering fill, fixed size — it never changes size after it is painted.
 */
export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-shimmer rounded-card border border-dashed border-line bg-[linear-gradient(110deg,var(--color-overlay)_0%,var(--color-raised)_40%,var(--color-overlay)_80%)] bg-[length:200%_100%] ${className}`}
    />
  );
}
