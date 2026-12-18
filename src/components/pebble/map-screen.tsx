"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import type { Finding, Screen } from "@/contracts/run";
import type { TesterRun } from "@/lib/run-state";
import { railOrder, sortedFindings, type RunState } from "@/lib/run-state";
import { MapStage } from "./MapStage";
import { PebbleAvatar } from "./PebbleAvatar";
import { ProblemCard } from "./ProblemCard";
import { RunHeader } from "./RunHeader";
import { ScreenNode } from "./ScreenNode";
import { TesterCard } from "./TesterCard";
import { Tip } from "./Tip";

/** Lanes: the map's fallback — one row per tester, their screens left to right. */
function Lanes({ state, onOpenFinding }: { state: RunState; onOpenFinding: (findingId: string) => void }) {
  const testers = state.testerOrder
    .map((id) => state.testers[id])
    .filter((t): t is TesterRun => Boolean(t));
  const findingsFor = (screenId: string): Finding[] =>
    sortedFindings(state).filter((f) => f.screenId === screenId);

  return (
    <div className="bg-dots flex-1 overflow-auto p-6">
      <div className="flex flex-col gap-6">
        {testers.map((t) => {
          const screenIds = new Set<string>();
          for (const e of state.edges) {
            if (e.testerIds.includes(t.id)) {
              screenIds.add(e.from);
              screenIds.add(e.to);
            }
          }
          // A tester who never walked an edge (stuck on the first screen) still
          // has a last frame to show.
          if (screenIds.size === 0 && t.screenId) screenIds.add(t.screenId);
          const screens = [...screenIds]
            .map((id) => state.screens[id])
            .filter((s): s is Screen => Boolean(s))
            .sort((a, b) => a.depth - b.depth);
          return (
            <div key={t.id} className="flex items-center gap-4">
              <span className="flex w-[140px] shrink-0 items-center gap-2">
                <PebbleAvatar seed={t.seed} situations={t.situations} size={28} status={t.status} />
                <span className="clamp-1 text-label text-fg-2">{t.role}</span>
              </span>
              <span className="flex items-center gap-2">
                {screens.map((s) => (
                  <span key={s.id} className="flex items-center gap-2">
                    <ScreenNode
                      screen={s}
                      width={96}
                      visitors={[t]}
                      pins={findingsFor(s.id)
                        .filter((f) => f.testerIds.includes(t.id))
                        .map((f) => ({
                          index: f.index,
                          severity: f.severity,
                          count: 1,
                          onClick: () => onOpenFinding(f.id),
                        }))}
                      state="ready"
                    />
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Screen (c): the map — cast rail, stage, problems strip. */
export function MapScreen({ state, runId }: { state: RunState; runId: string }) {
  const router = useRouter();
  const [replayKey, setReplayKey] = useState(0);
  const [highlight, setHighlight] = useState<string | null>(null);

  const findings = sortedFindings(state);
  const screens = useMemo(
    () => state.screenOrder.map((id) => state.screens[id]).filter((s): s is Screen => Boolean(s)),
    [state.screenOrder, state.screens],
  );
  const testers = useMemo(
    () => state.testerOrder.map((id) => state.testers[id]).filter((t): t is TesterRun => Boolean(t)),
    [state.testerOrder, state.testers],
  );
  const fixedFindingIds = findings
    .filter((f) => state.fixes[f.id]?.verdict === "helped" || state.fixes[f.id]?.verdict === "no-difference" || state.fixes[f.id]?.verdict === "worse")
    .map((f) => f.id);

  const openFinding = (findingId: string) => {
    const finding = state.findings[findingId];
    if (finding) router.push(`/run/${runId}/problem/${finding.index}`);
  };

  const byAffected = [...findings].sort((a, b) => b.testerIds.length - a.testerIds.length);

  return (
    <div className="flex h-screen flex-col bg-canvas">
      <RunHeader
        appUrl={state.appUrl}
        faviconSrc={runId === "sample" ? "/sample/favicon.svg" : undefined}
        step={3}
        mode="review"
        connection="live"
        onReplay={() => setReplayKey((k) => k + 1)}
      />

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[264px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-line bg-surface p-3 lg:flex">
          <span className="nums px-3 pb-2 text-micro uppercase text-fg-3">
            Cast <span className="tabular-nums">{testers.length}</span>
          </span>
          {railOrder(state).map((t) => (
            <div
              key={t.id}
              tabIndex={0}
              onMouseEnter={() => setHighlight(t.id)}
              onMouseLeave={() => setHighlight(null)}
              onFocus={() => setHighlight(t.id)}
              onBlur={() => setHighlight(null)}
              className="rounded-chip focus-visible:outline-offset-2"
            >
              <TesterCard tester={t} status={t.status} variant="row" highlighted={highlight === t.id} />
            </div>
          ))}
        </aside>

        {screens.length > 0 && (
          <div className="hidden min-w-0 flex-1 lg:block">
            <MapStage
              screens={screens}
              edges={state.edges}
              testers={state.testers}
              findings={findings}
              highlightTesterId={highlight}
              onOpenFinding={openFinding}
              replayKey={replayKey}
              fixedFindingIds={fixedFindingIds}
            />
          </div>
        )}
        {testers.length > 0 && (
          <div className="flex min-w-0 flex-1 lg:hidden">
            <Lanes state={state} onOpenFinding={openFinding} />
          </div>
        )}
        {screens.length === 0 && testers.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <PebbleAvatar seed="pebble" situations={["knows"]} size={64} />
            <p className="text-body text-fg-2">The map did not come together for this run.</p>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="h-10 rounded-chip bg-fg px-5 text-label font-semibold text-on-fill"
            >
              Try again
            </button>
          </div>
        )}
      </div>

      <div className="flex h-[136px] shrink-0 items-center gap-3 overflow-x-auto border-t border-line bg-surface px-4">
        <span className="nums shrink-0 text-micro uppercase text-fg-3">
          Problems <span className="tabular-nums">{findings.length}</span>
        </span>
        {findings.length === 0 ? (
          <span className="flex items-center gap-2 text-label text-through">
            <CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" />
            Nobody got stuck.
          </span>
        ) : (
          <div className="flex gap-3">
            {byAffected.map((f) => (
              <ProblemCard
                key={f.id}
                finding={f}
                screen={state.screens[f.screenId]}
                testers={state.testers}
                verdict={
                  state.fixes[f.id]?.verdict && state.fixes[f.id]?.total
                    ? {
                        verdict: state.fixes[f.id].verdict!,
                        through: state.fixes[f.id].through ?? 0,
                        total: state.fixes[f.id].total ?? 0,
                        cleared: state.fixes[f.id].cleared,
                      }
                    : undefined
                }
                onOpen={() => openFinding(f.id)}
              />
            ))}
          </div>
        )}
        {findings.length > 1 && (
          <Tip label="Open a problem to see the fix.">
            <span className="nums shrink-0 text-caption text-fg-3">{findings.length} problems</span>
          </Tip>
        )}
      </div>
    </div>
  );
}
