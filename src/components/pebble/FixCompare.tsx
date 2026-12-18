"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Lightbulb, LoaderCircle, MousePointerClick, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { AnnotationLayer } from "./AnnotationLayer";
import { DeviceFrame } from "./DeviceFrame";
import { Skeleton } from "./Skeleton";
import { useDecodedCapture } from "./use-decoded";
import type { Capture } from "@/contracts/run";
import type { FixCompareProps } from "./types";

// A framed phone is about 2.32 times as tall as it is wide: this keeps both phones on one screen with the controls above.
const PHONE_SIZE = { maxWidth: "min(340px, calc((100vh - 230px) / 2.32))" };

export type AfterSlot = "prompt" | "working" | "ready" | "idea" | "error";

/** What the After screen shows for a compare state: a prompt, a loader, the fixed copy, or why there is none. */
export function afterSlot(state: FixCompareProps["state"], hasAfter: boolean): AfterSlot {
  if (state === "ready") return hasAfter ? "ready" : "working";
  if (state === "applying" || state === "loading") return "working";
  if (state === "untestable") return "idea";
  if (state === "error") return "error";
  return "prompt";
}

/**
 * Before and after, side by side in the device the testers used: two iPhones for a
 * phone problem, two laptops for a desktop one. Labels sit above the frames so
 * nothing covers the page itself.
 */
export function FixCompare({ before, beforeAnnotations, after, afterAnnotations, testers, state }: FixCompareProps) {
  const reduced = useReducedMotion();
  const shownAfter = useDecodedCapture(after);
  const slot = afterSlot(state, Boolean(shownAfter));
  const phone = before.device === "phone";
  // The problem's title is already beside the shots, so only the box and its number go on the page.
  const boxes = beforeAnnotations.filter((a) => a.kind !== "note");

  return (
    <div className={`grid grid-cols-2 ${phone ? "gap-3 sm:gap-6 xl:gap-10" : "gap-3 sm:gap-4 xl:gap-6"} ${phone ? "mx-auto w-full max-w-[760px]" : ""}`}>
      <Column label="Before" detail="What the testers saw" tone="problem" phone={phone}>
        <DeviceFrame capture={before} className={phone ? "mx-auto w-full" : ""} style={phone ? PHONE_SIZE : undefined}>
          <Shot capture={before} alt="The captured screen before the fix" />
          {state !== "loading" && <AnnotationLayer capture={before} annotations={boxes} testers={testers} tone="problem" />}
        </DeviceFrame>
      </Column>

      <Column label="After" detail={slot === "ready" ? "The same screen with the fix" : "With the fix"} tone="fixed" phone={phone}>
        <DeviceFrame capture={shownAfter ?? before} className={phone ? "mx-auto w-full" : ""} style={phone ? PHONE_SIZE : undefined}>
          {slot === "ready" && shownAfter ? (
            <motion.div className="absolute inset-0" initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.01 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
              <Shot capture={shownAfter} alt="The same screen with the fix applied" />
              <AnnotationLayer capture={shownAfter} annotations={afterAnnotations ?? []} testers={testers} tone="fixed" />
            </motion.div>
          ) : (
            <Waiting slot={slot} before={before} />
          )}
        </DeviceFrame>
      </Column>
    </div>
  );
}

function Column({ label, detail, tone, phone, children }: { label: string; detail: string; tone: "problem" | "fixed"; phone: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-3 ${phone ? "items-center" : ""}`}>
      <span className="flex items-center gap-2">
        <span className={`block h-2 w-2 rounded-full ${tone === "problem" ? "bg-stuck" : "bg-through"}`} aria-hidden="true" />
        <span className="text-label font-semibold text-fg">{label}</span>
        <span className="hidden text-caption text-fg-3 sm:inline">{detail}</span>
      </span>
      {children}
    </div>
  );
}

function Shot({ capture, alt }: { capture: Capture; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={capture.src}
      srcSet={`${capture.src} 1x, ${capture.src2x} 2x`}
      width={capture.width}
      height={capture.height}
      alt={alt}
      className="absolute inset-0 h-full w-full object-cover object-top"
      draggable="false"
    />
  );
}

/** The After screen before there is an After: a faded copy of the page with what to do or what is happening. */
function Waiting({ slot, before }: { slot: AfterSlot; before: Capture }) {
  const message =
    slot === "working"
      ? { icon: <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />, text: "Trying it on a copy of the page…" }
      : slot === "idea"
        ? { icon: <Lightbulb size={18} aria-hidden="true" />, text: "This one is an idea we could not try on a copy." }
        : slot === "error"
          ? { icon: <TriangleAlert size={18} style={{ color: "var(--color-slowed)" }} aria-hidden="true" />, text: "We could not try this change on a copy. The suggestion still stands." }
          : { icon: <MousePointerClick size={18} aria-hidden="true" />, text: "Press Try this fix and the fixed page shows up here." };
  return (
    <div className="absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before.src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover object-top opacity-25 blur-[2px] grayscale" />
      {slot === "working" && <Skeleton className="absolute inset-0 rounded-none opacity-60" />}
      <div className="absolute inset-0 flex items-center justify-center p-6">
        <span className="flex max-w-[260px] flex-col items-center gap-2 rounded-card bg-[#111214]/90 px-4 py-3 text-center text-label text-white shadow-lift">
          {message.icon}
          {message.text}
        </span>
      </div>
    </div>
  );
}
