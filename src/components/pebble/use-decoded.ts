"use client";

import { useEffect, useState } from "react";
import type { Capture } from "@/contracts/run";

/**
 * A new frame replaces the old one only after `img.decode()` resolves, so the
 * crossfade never shows a half-painted image.
 */
export function useDecodedCapture(capture: Capture | undefined): Capture | undefined {
  const [shown, setShown] = useState<Capture | undefined>(capture);

  useEffect(() => {
    if (!capture || (shown && capture.src === shown.src)) return;
    let cancelled = false;
    const image = new Image();
    image.src = capture.src;
    image
      .decode()
      .then(() => {
        if (!cancelled) setShown(capture);
      })
      .catch(() => {
        // decode is a hint, not a contract: show it anyway.
        if (!cancelled) setShown(capture);
      });
    return () => {
      cancelled = true;
    };
  }, [capture, shown]);

  // Once the after capture is gone, do not keep showing the old one.
  if (!capture) return undefined;
  return shown ?? capture;
}
