/**
 * UI types. The data shapes come from the frozen contract (re-exported, never
 * redefined); everything here is UI-only: component props.
 */
import type { ReactNode } from "react";
import type {
  Annotation,
  Capture,
  Edge,
  Finding,
  Outcome,
  Screen,
  Tester,
  TesterStatus,
  Verdict,
} from "@/contracts/run";

export type {
  SituationId,
  Outcome,
  TesterStatus,
  FixKind,
  Verdict,
  Rect,
  Capture,
  Tester,
  Screen,
  Edge,
  Annotation,
  Finding,
  CastingCheck,
  RunStats,
  UsageSnapshot,
  RunEvent,
  RunEventType,
  StartRunRequest,
  StartRunResponse,
} from "@/contracts/run";
export { TESTABLE_FIX_KINDS } from "@/contracts/run";

export type { FixUiState, RunPhase, TesterRun, FixState, WaveInfo, RunState } from "@/lib/run-state";

// --- Component props (spec section 4) ---

export interface PebbleAvatarProps {
  seed: string;
  situations: Tester["situations"];
  size: 20 | 28 | 40 | 64;
  status?: TesterStatus;
}

export interface TesterCardProps {
  tester: Tester;
  status: TesterStatus;
  variant: "live" | "row" | "quote";
  frame?: Capture;
  pointer?: { x: number; y: number; clicked: boolean };
  thought?: string;
  quote?: string;
  step?: number;
  maxSteps?: number;
  highlighted?: boolean;
  dimmed?: boolean;
  onHover?: (id: string | null) => void;
  onSelect?: (id: string) => void;
}

export interface ScreenNodeProps {
  screen: Screen;
  width: 208 | 176 | 144 | 96;
  visitors: Tester[];
  pins: FindingPinProps[];
  state: "ghost" | "ready" | "dimmed" | "active";
  onOpen?: (screenId: string) => void;
}

export interface FindingPinProps {
  index: number;
  severity: "stuck" | "slowed";
  count: number;
  fixed?: boolean;
  size?: "sm" | "md";
  selected?: boolean;
  onClick?: () => void;
}

export interface AnnotationLayerProps {
  capture: Capture;
  annotations: Annotation[];
  testers: Record<string, Tester>;
  tone: "problem" | "fixed";
  activeId?: string;
  spotlight?: boolean;
  onSelect?: (id: string) => void;
}

export interface FixCompareProps {
  before: Capture;
  beforeAnnotations: Annotation[];
  after?: Capture;
  afterAnnotations?: Annotation[];
  testers: Record<string, Tester>;
  state: "loading" | "idle" | "applying" | "ready" | "untestable" | "error";
  position: number;
  onPositionChange: (p: number) => void;
  autoWipe?: boolean;
}

export type VerdictBadgeProps =
  | { kind: "tester"; before: Outcome; after?: Outcome; cleared?: boolean }
  | { kind: "summary"; verdict: Verdict; through: number; total: number; cleared?: number };

export interface WaveCounterProps {
  wave: number;
  wavesDone: number;
  testers: number;
  screens: number;
  problems: number;
  newThisWave: number;
  hiddenEstimate: number | null;
  state: "casting" | "running" | "stopped";
  stopReason?: string;
}

export interface RunHeaderProps {
  appUrl: string;
  faviconSrc?: string;
  step: 1 | 2 | 3 | 4;
  elapsedMs?: number;
  mode: "blocking" | "review";
  connection: "live" | "reconnecting";
  onStop?: () => void;
  /** Stop was pressed and the run has not finished yet. */
  stopping?: boolean;
  onBack?: () => void;
  onReplay?: () => void;
}

export interface TickNumberProps {
  value: number;
  suffix?: string;
}

export interface MapStageProps {
  screens: Screen[];
  edges: Edge[];
  testers: Record<string, Tester>;
  findings: Finding[];
  highlightTesterId: string | null;
  onOpenFinding: (findingId: string) => void;
  replayKey: number;
  /** Findings whose retest verdict has landed; their pins turn green. */
  fixedFindingIds?: string[];
}

export interface ProblemCardProps {
  finding: Finding;
  /** The screen the finding is on; the strip card crops its capture. */
  screen?: Screen;
  testers: Record<string, Tester>;
  verdict?: { verdict: Verdict; through: number; total: number; cleared?: number };
  onOpen: () => void;
}

export interface TipProps {
  label: string;
  children?: ReactNode;
}

export interface SkeletonProps {
  className?: string;
}
