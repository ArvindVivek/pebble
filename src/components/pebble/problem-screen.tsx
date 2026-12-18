"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Copy,
  EyeOff,
  Highlighter,
  Lightbulb,
  LoaderCircle,
  MessageCircleQuestion,
  PenLine,
  Replace,
  SquarePlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Annotation, FixKind, Outcome, Screen } from "@/contracts/run";
import { sortedFindings, type RunState } from "@/lib/run-state";
import { useRun } from "@/lib/use-run";
import { demoSession } from "@/lib/demo-session";
import { FixCompare } from "./FixCompare";
import { LiveFrame } from "./LiveFrame";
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

const FALLBACK_FIX_KIND = { icon: Replace, label: "Change" };

/** Icon and short label for a fix kind; falls back for unknown kinds in malformed events. */
export function fixKindMeta(kind: FixKind): { icon: LucideIcon; label: string } {
  return (FIX_KIND as Record<string, { icon: LucideIcon; label: string } | undefined>)[kind] ?? FALLBACK_FIX_KIND;
}

/**
 * Which way ArrowLeft/ArrowRight should move between problems, or 0 to ignore.
 * Modifier combos (Cmd+Left is browser Back on macOS), text fields, sliders,
 * editable regions and tabs keep their own arrow-key behavior.
 */
export function arrowDirection(e: {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  target: { tagName?: string; isContentEditable?: boolean; getAttribute?: (name: string) => string | null } | null;
}): -1 | 0 | 1 {
  if (e.metaKey || e.ctrlKey || e.altKey) return 0;
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return 0;
  const target = e.target;
  if (target) {
    if (target.isContentEditable) return 0;
    const tag = target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return 0;
    const role = target.getAttribute?.("role");
    if (role === "slider" || role === "tab") return 0;
  }
  return e.key === "ArrowLeft" ? -1 : 1;
}

/** Shortest path of screens from the entry to the finding's screen. */
export function pathTo(state: RunState, screenId: string): Screen[] {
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
  const [view, setView] = useState<"shots" | "live">("shots");
  const [liveFixed, setLiveFixed] = useState(true);
  const copyTimer = useRef<number | null>(null);

  // Moving between problems replaces the page, so Back still returns to the map.
  const goTo = (target: number) => {
    setPosition(1);
    router.replace(`/run/${runId}/problem/${target}`, { scroll: false });
  };

  const findings = sortedFindings(state);
  const finding = findings.find((f) => f.index === index);

  // Previous and next problem with the arrow keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const delta = arrowDirection({
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        target: e.target as HTMLElement | null,
      });
      if (delta === 0) return;
      const next = findings.find((f) => f.index === index + delta);
      if (next) {
        e.preventDefault();
        setPosition(1);
        router.replace(`/run/${runId}/problem/${next.index}`, { scroll: false });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [findings, index, router, runId]);

  // Clear the "Copied" timer if the screen goes away.
  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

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
  const retests = new Map((fix?.retests ?? []).map((r) => [r.testerId, r]));
  const fixMeta = fixKindMeta(finding.fix.kind);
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
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        setCopied(false);
        copyTimer.current = null;
      }, 2000);
    } catch (error) {
      console.error("pebble: clipboard write failed", error);
    }
  };

  const at = findings.findIndex((f) => f.id === finding.id);
  const prev = findings[at - 1];
  const next = findings[at + 1];
  // The demo site is served from our own origin, so its real pages can be opened and fixed in place.
  const livePath = runId === "demo" && screen?.path.startsWith("/demo-target") ? screen.path : undefined;
  const liveFixable = finding.fix.testable && ["remove", "reword", "stand-out"].includes(finding.fix.kind);
  const demoCanTry = runId !== "demo" || demoSession().hasRecordedFix(finding.id);
  const enter = reduced ? { opacity: 0 } : { opacity: 0, y: 10 };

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
        {/* Every problem, so moving between them is one click */}
        <nav aria-label="Problems" className="hidden w-[272px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-line bg-surface p-3 xl:flex">
          <span className="nums flex items-center justify-between px-2 pb-2 text-micro uppercase text-fg-3">
            Problems found <span className="tabular-nums">{findings.length}</span>
          </span>
          {findings.map((f, i) => {
            const active = f.id === finding.id;
            const tried = state.fixes[f.id]?.verdict;
            return (
              <motion.button
                key={f.id}
                type="button"
                onClick={() => goTo(f.index)}
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(i * 0.03, 0.3), duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-start gap-2.5 rounded-card px-2.5 py-2 text-left transition-colors duration-[120ms] ${
                  active ? "text-fg" : "text-fg-2 hover:bg-raised hover:text-fg"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="problem-active"
                    className="absolute inset-0 rounded-card border border-line-strong bg-raised"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
                <span
                  className={`nums relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    f.severity === "stuck" ? "bg-stuck/14 text-stuck" : "bg-slowed/14 text-slowed"
                  }`}
                >
                  {f.index}
                </span>
                <span className="relative flex min-w-0 flex-col gap-0.5">
                  <span className="clamp-2 text-label">{f.title}</span>
                  <span className="nums flex items-center gap-1.5 text-caption text-fg-3">
                    <Users size={11} strokeWidth={1.75} aria-hidden="true" />
                    {f.testerIds.length}
                    <span aria-hidden="true">·</span>
                    {fixKindMeta(f.fix.kind).label}
                    {tried && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className={tried === "helped" ? "text-through" : "text-fg-2"}>tried</span>
                      </>
                    )}
                  </span>
                </span>
              </motion.button>
            );
          })}
        </nav>

        {/* Before and after */}
        <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-chip border border-line bg-surface p-1">
              <button
                type="button"
                onClick={() => prev && goTo(prev.index)}
                disabled={!prev}
                aria-label="Previous problem"
                className="flex h-7 w-7 items-center justify-center rounded-chip text-fg-2 transition-colors duration-[120ms] hover:bg-overlay hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <span className="nums px-2 text-label text-fg">
                Problem <span className="tabular-nums">{at + 1}</span> <span className="text-fg-3">of {findings.length}</span>
              </span>
              <button
                type="button"
                onClick={() => next && goTo(next.index)}
                disabled={!next}
                aria-label="Next problem"
                className="flex h-7 w-7 items-center justify-center rounded-chip text-fg-2 transition-colors duration-[120ms] hover:bg-overlay hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <span className="hidden text-caption text-fg-3 md:inline">or use the arrow keys</span>

            {livePath && (
              <div
                role="tablist"
                aria-label="How to view it"
                onKeyDown={(e) => {
                  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                  e.preventDefault();
                  const nextView = view === "shots" ? "live" : "shots";
                  setView(nextView);
                  document.getElementById(`view-tab-${nextView}`)?.focus();
                }}
                className="ml-auto flex items-center gap-1 rounded-chip border border-line bg-surface p-1"
              >
                {([
                  ["shots", Camera, "What testers saw"],
                  ["live", Globe, "Try the page yourself"],
                ] as const).map(([key, Icon, label]) => (
                  <button
                    key={key}
                    id={`view-tab-${key}`}
                    type="button"
                    role="tab"
                    aria-selected={view === key}
                    aria-controls="problem-view"
                    onClick={() => setView(key)}
                    className={`relative flex h-7 items-center gap-1.5 rounded-chip px-3 text-label transition-colors duration-[120ms] ${
                      view === key ? "text-fg" : "text-fg-2 hover:text-fg"
                    }`}
                  >
                    {view === key && (
                      <motion.span layoutId="view-tab" className="absolute inset-0 rounded-chip bg-overlay" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                    )}
                    <Icon size={14} strokeWidth={1.75} className="relative" aria-hidden="true" />
                    <span className="relative">{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${finding.id}-${view}`}
              id="problem-view"
              role={livePath ? "tabpanel" : undefined}
              aria-labelledby={livePath ? `view-tab-${view}` : undefined}
              initial={enter}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col gap-3"
            >
              {view === "live" && livePath ? (
                <>
                  {liveFixable && (
                    <div className="flex items-center gap-3 text-label">
                      <span className="text-fg-2">Show the page</span>
                      <div className="flex items-center gap-1 rounded-chip border border-line bg-surface p-1">
                        {([
                          [false, "As it is now"],
                          [true, "With the fix"],
                        ] as const).map(([value, label]) => (
                          <button
                            key={label}
                            type="button"
                            aria-pressed={liveFixed === value}
                            onClick={() => setLiveFixed(value)}
                            className={`h-7 rounded-chip px-3 transition-colors duration-[120ms] ${
                              liveFixed === value ? (value ? "bg-through/14 text-through" : "bg-overlay text-fg") : "text-fg-2 hover:text-fg"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <LiveFrame key={`${livePath}-${liveFixable && liveFixed}`} path={livePath} finding={finding} fixed={liveFixable && liveFixed} />
                  {!liveFixable && (
                    <p className="flex items-center gap-2 text-caption text-fg-3">
                      <Lightbulb size={14} strokeWidth={1.75} aria-hidden="true" />
                      This fix needs a person to build it, so the page is shown as it is now.
                    </p>
                  )}
                </>
              ) : before ? (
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
            </motion.div>
          </AnimatePresence>

          {/* The facts at a glance */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: "Testers who hit it", value: `${finding.testerIds.length} of ${state.testerOrder.length}` },
              { label: "How bad", value: finding.severity === "stuck" ? "They got stuck" : "It slowed them down" },
              { label: "Page", value: screen?.title ?? screen?.path ?? "Unknown" },
              { label: "Kind of fix", value: `${fixMeta.label}${finding.fix.testable ? "" : " (by hand)"}` },
            ].map((tile, i) => (
              <motion.div
                key={`${finding.id}-${tile.label}`}
                initial={enter}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + i * 0.04, duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col gap-1 rounded-card border border-line bg-surface px-4 py-3"
              >
                <span className="text-micro uppercase text-fg-3">{tile.label}</span>
                <span className="clamp-2 text-label text-fg">{tile.value}</span>
              </motion.div>
            ))}
          </div>

          {/* Who these testers are and what they came to do */}
          <div className="rounded-card border border-line bg-surface p-4">
            <p className="pb-3 text-micro uppercase text-fg-3">What they came to do</p>
            <div className="grid gap-3 md:grid-cols-2">
              {finding.testerIds.map((id, i) => {
                const tester = state.testers[id];
                if (!tester) return null;
                return (
                  <motion.div
                    key={`${finding.id}-goal-${id}`}
                    initial={enter}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.12 + i * 0.05, duration: 0.24 }}
                    className="flex items-start gap-3 rounded-card bg-raised px-3 py-2.5"
                  >
                    <PebbleAvatar seed={tester.seed} situations={tester.situations} size={28} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="clamp-2 text-label text-fg">{tester.role}</span>
                      {tester.goal && <span className="clamp-2 text-caption text-fg-2">Wanted to {tester.goal.replace(/^./, (c) => c.toLowerCase())}</span>}
                      {tester.castReason && <span className="clamp-2 text-caption text-fg-3">{tester.castReason}</span>}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {path.length > 1 && (
            <div className="rounded-card border border-line bg-surface p-4">
              <p className="pb-3 text-micro uppercase text-fg-3">The steps that led here</p>
              <div className="flex flex-wrap items-center gap-2">
                {path.map((s, i) => (
                  <motion.span
                    key={s.id}
                    initial={enter}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.06, duration: 0.24 }}
                    className="flex items-center gap-2"
                  >
                    {i > 0 && <ChevronRight size={14} className="text-fg-3" aria-hidden="true" />}
                    <ScreenNode screen={s} width={144} visitors={[]} pins={[]} state="ready" />
                  </motion.span>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* The problem, the fix, the verdict */}
        <aside className="flex w-full shrink-0 flex-col gap-5 overflow-y-auto border-line bg-surface p-5 lg:w-[380px] lg:border-l">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={finding.id}
              initial={enter}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col gap-2"
            >
              <span className="flex items-center gap-2">
                <span className={`nums flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold ${
                  finding.severity === "stuck" ? "bg-stuck/14 text-stuck" : "bg-slowed/14 text-slowed"
                }`}>
                  {finding.index}
                </span>
                <span className="nums text-caption text-fg-3">{screen?.path}</span>
              </span>
              <h1 className="clamp-3 text-title">{finding.title}</h1>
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
            </motion.div>
          </AnimatePresence>

          <div className="flex flex-col gap-3">
            <Tip label="A place where a tester got stuck or slowed down.">
              <span className="text-micro uppercase text-fg-3">Who hit it, in their words</span>
            </Tip>
            {finding.testerIds.slice(0, 4).map((id, i) => (
              <motion.div
                key={`${finding.id}-${id}`}
                initial={enter}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06 + i * 0.05, duration: 0.24 }}
              >
                <TesterCard
                  tester={state.testers[id] ?? { id, seed: id, role: "Tester", goal: "", situations: ["new"], wave: 1, castReason: "" }}
                  status={state.testers[id]?.status ?? "queued"}
                  variant="quote"
                  quote={finding.quotes.find((q) => q.testerId === id)?.text}
                />
              </motion.div>
            ))}
            {finding.testerIds.length > 4 && (
              <span className="nums text-caption text-fg-3">+{finding.testerIds.length - 4} more</span>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-panel border border-line bg-raised p-4">
            <span className="flex items-center gap-2 text-micro uppercase text-fg-3">
              <FixIcon size={14} strokeWidth={1.75} aria-hidden="true" />
              Suggested fix
            </span>
            <p className="text-body text-fg">{finding.fix.text}</p>
            {finding.fix.replacementText && (
              <p className="rounded-card border border-line bg-surface px-3 py-2 text-label text-fg-2">
                New words: <span className="text-fg">&ldquo;{finding.fix.replacementText}&rdquo;</span>
              </p>
            )}
            {finding.fix.testable ? (
              !demoCanTry && compareState === "idle" ? (
                // No recording of this fix in the demo; point to a run that can try it.
                <Link
                  href="/"
                  className="flex h-10 items-center justify-center gap-2 rounded-chip border border-line-strong px-4 text-label font-semibold text-fg transition-colors duration-[120ms] hover:bg-surface focus-visible:outline-offset-4"
                >
                  Start your own run to try this fix
                </Link>
              ) : compareState === "idle" || compareState === "error" ? (
                <motion.button
                  type="button"
                  whileTap={reduced ? undefined : { scale: 0.97 }}
                  onClick={() => {
                    setView("shots");
                    tryFix(finding.id);
                  }}
                  className="flex h-10 items-center justify-center gap-2 rounded-chip bg-fg px-4 text-label font-semibold text-on-fill transition-opacity duration-[120ms] hover:opacity-90 focus-visible:outline-offset-4"
                >
                  {compareState === "error" ? "Try again" : "Try this fix"}
                </motion.button>
              ) : busy ? (
                <span className="flex h-10 items-center justify-center gap-2 rounded-chip bg-fg px-4 text-label font-semibold text-on-fill opacity-80">
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  {compareState === "loading" ? "Starting…" : fix?.after ? "Sending the testers back…" : "Trying it on a copy…"}
                </span>
              ) : null
            ) : (
              <span className="flex items-center gap-1.5 text-label text-fg-3">
                <Lightbulb size={14} strokeWidth={1.75} aria-hidden="true" />
                This one needs your hands. Copy it below.
              </span>
            )}
            {livePath && liveFixable && view === "shots" && (
              <button
                type="button"
                onClick={() => {
                  setLiveFixed(true);
                  setView("live");
                }}
                className="flex items-center justify-center gap-1.5 text-label text-fg-2 transition-colors duration-[120ms] hover:text-fg"
              >
                <Globe size={14} strokeWidth={1.75} aria-hidden="true" />
                Click through the fixed page
              </button>
            )}
          </div>

          {(busy || fix?.retests.length || fix?.verdict) && (
            <div className="flex flex-col gap-3">
              <Tip label="They saw your app once already, so this shows what changed for them.">
                <span className="text-micro uppercase text-fg-3">Same testers, second visit</span>
              </Tip>
              <ul className="flex flex-col gap-2">
                {finding.testerIds.map((id) => {
                  const tester = state.testers[id];
                  const before: Outcome = finding.severity === "stuck" ? "stuck" : "slowed";
                  const r = retests.get(id);
                  return (
                    <li
                      key={id}
                      className="flex items-start gap-3 rounded-card border border-line bg-raised/60 px-3 py-2"
                      title={tester?.role}
                    >
                      <span className="shrink-0">
                        {tester && <PebbleAvatar seed={tester.seed} situations={tester.situations} size={28} />}
                      </span>
                      <span className="min-w-0 flex-1 flex flex-col">
                        <span className="text-label text-fg clamp-1">{tester?.role}</span>
                        {!r ? (
                          <span className="text-label text-fg-3">Visiting again…</span>
                        ) : r.cleared ? (
                          <span className="text-label text-through">No longer hit it</span>
                        ) : r.seen?.length ? (
                          <span className="text-label text-fg-3 clamp-2">
                            Still said: &ldquo;{r.seen[0]}&rdquo;
                          </span>
                        ) : (
                          <span className="text-label text-fg-3">Still hit it</span>
                        )}
                      </span>
                      <span className="shrink-0">
                        <VerdictBadge kind="tester" before={before} after={r?.after} cleared={r?.cleared} />
                      </span>
                    </li>
                  );
                })}
              </ul>
              {fix?.verdict && fix.through !== undefined && fix.total !== undefined && (
                <motion.span
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  className="flex items-center rounded-card border border-line bg-raised px-4 py-3"
                >
                  <VerdictBadge kind="summary" verdict={fix.verdict} through={fix.through} total={fix.total} cleared={fix.cleared} />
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
