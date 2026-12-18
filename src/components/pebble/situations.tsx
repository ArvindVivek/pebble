import {
  GraduationCap,
  Keyboard,
  Smartphone,
  Sprout,
  Sun,
  Timer,
  WifiLow,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import type { SituationId } from "@/contracts/run";

/** Situation metadata: the label users read, its icon, and its stone tint. */
export const SITUATIONS: Record<SituationId, { label: string; icon: LucideIcon; tint: string; tintHex: string }> = {
  phone: { label: "Phone", icon: Smartphone, tint: "var(--color-stone-phone)", tintHex: "#8FC7F2" },
  hurry: { label: "Hurry", icon: Timer, tint: "var(--color-stone-hurry)", tintHex: "#F2A98F" },
  new: { label: "New", icon: Sprout, tint: "var(--color-stone-new)", tintHex: "#F2C8E0" },
  zoomed: { label: "Zoomed in", icon: ZoomIn, tint: "var(--color-stone-zoomed)", tintHex: "#C3B5F0" },
  slow: { label: "Slow line", icon: WifiLow, tint: "var(--color-stone-slow)", tintHex: "#D8CBA8" },
  keyboard: { label: "Keyboard", icon: Keyboard, tint: "var(--color-stone-keyboard)", tintHex: "#9ADBD0" },
  sunlight: { label: "Sunlight", icon: Sun, tint: "var(--color-stone-sunlight)", tintHex: "#F0DE8C" },
  knows: { label: "Knows it", icon: GraduationCap, tint: "var(--color-stone-knows)", tintHex: "#C2C7D0" },
};

export const SITUATION_ORDER: SituationId[] = [
  "phone", "hurry", "new", "zoomed", "slow", "keyboard", "sunlight", "knows",
];
