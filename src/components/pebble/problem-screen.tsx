"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  Copy,
  EyeOff,
  Highlighter,
  Lightbulb,
  LoaderCircle,
  MessageCircleQuestion,
  PenLine,
  Replace,
  SquarePlus,
  type LucideIcon,
} from "lucide-react";
import type { Annotation, FixKind, Outcome, Screen } from "@/contracts/run";
import { sortedFindings, type RunState } from "@/lib/run-state";
import { useRun } from "@/lib/use-run";
import { FixCompare } from "./FixCompare";
import { PebbleAvatar } from "./PebbleAvatar";
import { RunHeader } from "./RunHeader";
import { ScreenNode } from "./ScreenNode";
import { Skeleton } from "./Skeleton";
import { TesterCard } from "./TesterCard";
import { Tip } from "./Tip";
import { VerdictBadge } from "./VerdictBadge";

const FIX_KIND: Record<FixKind, { icon: LucideIcon; label: string }> = {
  remove: { icon: EyeOff, label: "Remove" },
  reword: { icon: PenLine, label: "Reword" },
  "stand-out": { icon: Highlighter, label: "Make it stand out" },
  change: { icon: Replace, label: "Change" },
  add: { icon: SquarePlus, label: "Add" },
  ask: { icon: MessageCircleQuestion, label: "Ask" },
};

/** Shortest path of screens from the entry to the finding's screen. */
function pathTo(state: RunState, screenId: string): Screen[] {
  const entry = state.screenOrder.map((id) => state.screens[id]).find((s) => s.depth === 0);
  if (!entry) return [];
  const prev = new Map<string, string>();
  const queue = [entry.id];
  const seen = new Set([entry.id]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === screenId) break;
    for (const edge of state.edges) {
      if (edge.from === current && !seen.has(edge.to)) {
        seen.add(edge.to);
        prev.set(edge.to, current);
        queue.push(edge.to);
      }
    }
  }
  if (!seen.has(screenId)) return [];
  const path: Screen[] = [];
  for (let at = screenId; at; at = prev.get(at)!) {
    const screen = state.screens[at];
    if (screen) path.unshift(screen);
    if (at === entry.id) break;
  }
  return path;
}

/** Screen (d): the problem and the fix. The cast comes back here. */
export function ProblemScreen({ runId, index }: { runId: string; index: number }) {
  const { state, connection, fixPending, tryFix } = useRun(runId, { instant: runId === "sample" || runId === "demo" });
  const router = useRouter();
  const reduced = useReducedMotion();
  const [position, setPosition] = useState(1);
  const [copied, setCopied] = useState(false);

  const findings = sortedFindings(state);
  const finding = findings.find((f) => f.index === index);

  // Previous and next problem with the arrow keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.getAttribute("role") === "slider" || target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const delta = e.key === "ArrowLeft" ? -1 : 1;
        const next = findings.find((f) => f.index === index + delta);
        if (next) {
          e.preventDefault();
          router.push(`/run/${runId}/problem/${next.index}`);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [findings, index, router, runId]);

  const fix = finding ? state.fixes[finding.id] : undefined;
  const compareState = !finding
    ? "loading"
    : fixPending === finding.id
      ? "loading"
      : (fix?.state ?? "idle");

  // The capture splits as soon as the fix is being applied.
  useEffect(() => {
    if (compareState === "applying" && position >= 0.99) {
      const t = window.setTimeout(() => setPosition(0.5), 160);
      return () => window.clearTimeout(t);
    }
  }, [compareState, position]);

  const afterAnnotations: Annotation[] | undefined = fix?.changed
    ? [{ id: "changed", kind: "box", rect: fix.changed }]
    : undefined;

  // A replay or a live run sends problems over time: until the run ends, a
  // problem that has not arrived yet is still loading, not missing.
  const stillComing = !finding && state.phase !== "done" && state.phase !== "failed";
  if ((!state.appUrl && state.eventCount === 0) || stillComing) {
    return (
      <div className="flex min-h-screen flex-col gap-4 p-6">
        <Skeleton className="h-14 w-full" />
        <div className="flex flex-1 gap-6">
          <Skeleton className="flex-1" />
          <Skeleton className="w-[380px]" />
        </div>
      </div>
    );
  }

  if (!finding) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-canvas text-center">
        <PebbleAvatar seed="pebble" situations={["knows"]} size={64} />
        <p className="text-body text-fg-2">That problem is not in this run.</p>
        <button
          type="button"
          onClick={() => router.push(`/run/${runId}`)}
          className="h-10 rounded-chip border border-line bg-raised px-5 text-label text-fg"
        >
          Back to the map
        </button>
      </div>
    );
  }

  const screen = state.screens[finding.screenId];
  // Annotations are drawn against the frame the problem was reported on.
  const before = finding.view?.capture ?? screen?.capture;
  const busy = compareState === "loading" || compareState === "applying";
  const retests = new Map((fix?.retests ?? []).map((r) => [r.testerId, r.after]));
  const fixMeta = FIX_KIND[finding.fix.kind];
  const FixIcon = fixMeta.icon;
  const path = pathTo(state, finding.screenId);

  const copyFix = async () => {
    const text = [
      `Fix for ${screen?.path ?? "this page"}: ${finding.fix.text}.`,
      finding.selector ? `Element: ${finding.selector}.` : "",
      finding.fix.replacementText ? `Use the words: "${finding.fix.replacementText}".` : "",
    ]
      .filter(Boolean)
      .join(" ");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("pebble: clipboard write failed", error);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-canvas">
      <RunHeader
        appUrl={state.appUrl}
        faviconSrc={runId === "sample" ? "/sample/favicon.svg" : undefined}
        step={4}
        mode={busy ? "blocking" : "review"}
        connection={connection}
        onBack={() => router.push(`/run/${runId}`)}
        onStop={() => router.push(`/run/${runId}`)}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Before and after */}
        <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-6">
          {before ? (
            <FixCompare
              before={before}
              beforeAnnotations={finding.annotations}
              after={fix?.after}
              afterAnnotations={afterAnnotations}
              testers={state.testers}
              state={compareState}
              position={position}
              onPositionChange={setPosition}
              autoWipe
            />
          ) : (
            <Skeleton className="aspect-[16/10] w-full" />
          )}

          {path.length > 1 && (
            <div>
              <p className="pb-2 text-micro uppercase text-fg-3">The steps that led here</p>
              <div className="flex items-center gap-2">
                {path.map((s, i) => (
                  <span key={s.id} className="flex items-center gap-2">
                    {i > 0 && <span className="h-px w-4 bg-line-strong" aria-hidden="true" />}
                    <ScreenNode screen={s} width={96} visitors={[]} pins={[]} state="ready" />
                  </span>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* The problem, the fix, the verdict */}
        <aside className="flex w-full shrink-0 flex-col gap-5 overflow-y-auto border-line bg-surface p-5 lg:w-[380px] lg:border-l">
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-2">
              <span className={`nums flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold ${
                finding.severity === "stuck" ? "bg-stuck/14 text-stuck" : "bg-slowed/14 text-slowed"
              }`}>
                {finding.index}
              </span>
              <span className="nums text-caption text-fg-3">{screen?.path}</span>
            </span>
            <h1 className="clamp-2 text-title">{finding.title}</h1>
            <span className="flex items-center gap-2">
              {/* Same wording as the problem card: who hit it, at what severity. */}
              <span
                className={`nums flex items-center gap-1.5 rounded-full px-3 py-1 text-label ${
                  finding.severity === "stuck" ? "bg-stuck/14 text-stuck" : "bg-slowed/14 text-slowed"
                }`}
              >
                {finding.testerIds.length} {finding.severity === "stuck" ? "stuck" : "slowed"} here
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-3">
            <Tip label="A place where a tester got stuck or slowed down.">
              <span className="text-micro uppercase text-fg-3">Who hit it</span>
            </Tip>
            {finding.testerIds.slice(0, 3).map((id) => (
              <TesterCard
                key={id}
                tester={state.testers[id] ?? { id, seed: id, role: "Tester", goal: "", situations: ["new"], wave: 1, castReason: "" }}
                status={state.testers[id]?.status ?? "queued"}
                variant="quote"
                quote={finding.quotes.find((q) => q.testerId === id)?.text}
              />
            ))}
            {finding.testerIds.length > 3 && (
              <span className="nums text-caption text-fg-3">+{finding.testerIds.length - 3} more</span>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-panel border border-line bg-raised p-4">
            <span className="flex items-center gap-2 text-micro uppercase text-fg-3">
              <FixIcon size={14} strokeWidth={1.75} aria-hidden="true" />
              Suggested fix
            </span>
            <p className="text-body text-fg">{finding.fix.text}</p>
            {finding.fix.testable ? (
              runId === "demo" && compareState === "idle" ? (
                // The recorded demo cannot run new fixes; point to a run that can.
                <Link
                  href="/"
                  className="flex h-10 items-center justify-center gap-2 rounded-chip border border-line-strong px-4 text-label font-semibold text-fg transition-colors duration-[120ms] hover:bg-surface focus-visible:outline-offset-4"
                >
                  Start your own run to try this fix
                </Link>
              ) : compareState === "idle" || compareState === "error" ? (
                <button
                  type="button"
                  onClick={() => tryFix(finding.id)}
                  className="flex h-10 items-center justify-center gap-2 rounded-chip bg-fg px-4 text-label font-semibold text-on-fill transition-opacity duration-[120ms] hover:opacity-90 focus-visible:outline-offset-4"
                >
                  {compareState === "error" ? "Try again" : "Try this fix"}
                </button>
              ) : busy ? (
                <span className="flex h-10 items-center justify-center gap-2 rounded-chip bg-fg px-4 text-label font-semibold text-on-fill opacity-80">
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  {compareState === "loading" ? "Starting…" : "Trying it on a copy…"}
                </span>
              ) : null
            ) : (
              <span className="flex items-center gap-1.5 text-label text-fg-3">
                <Lightbulb size={14} strokeWidth={1.75} aria-hidden="true" />
                This one needs your hands — copy it below.
              </span>
            )}
          </div>

          {(busy || fix?.retests.length || fix?.verdict) && (
            <div className="flex flex-col gap-3">
              <Tip label="They saw your app once already, so this shows what changed for them.">
                <span className="text-micro uppercase text-fg-3">Same testers, second visit</span>
              </Tip>
              <span className="flex items-center gap-2">
                {finding.testerIds.map((id) => {
                  const tester = state.testers[id];
                  const before: Outcome = finding.severity === "stuck" ? "stuck" : "slowed";
                  return (
                    <span key={id} className="flex flex-col items-center gap-1" title={tester?.role}>
                      {tester && <PebbleAvatar seed={tester.seed} situations={tester.situations} size={28} />}
                      <VerdictBadge kind="tester" before={before} after={retests.get(id)} />
                    </span>
                  );
                })}
              </span>
              {fix?.verdict && fix.through !== undefined && fix.total !== undefined && (
                <motion.span
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  className="flex items-center rounded-card border border-line bg-raised px-4 py-3"
                >
                  <VerdictBadge kind="summary" verdict={fix.verdict} through={fix.through} total={fix.total} />
                </motion.span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={copyFix}
            disabled={busy}
            className="mt-auto flex h-10 items-center justify-center gap-2 rounded-chip border border-line bg-raised px-4 text-label text-fg transition-colors duration-[120ms] hover:bg-overlay disabled:opacity-40"
          >
            {copied ? <Check size={16} strokeWidth={1.75} style={{ color: "var(--color-through)" }} aria-hidden="true" /> : <Copy size={16} strokeWidth={1.75} aria-hidden="true" />}
            {copied ? "Copied" : "Copy fix for your agent"}
          </button>
        </aside>
      </div>
    </div>
  );
}
