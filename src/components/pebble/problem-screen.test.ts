import { describe, expect, it } from "vitest";
import type { FixKind, Screen } from "@/contracts/run";
import { emptyRun, type RunState } from "@/lib/run-state";
import { arrowDirection, fixKindMeta, pathTo } from "./problem-screen";

const screen = (id: string, depth: number): Screen => ({
  id,
  title: id,
  path: `/${id}`,
  depth,
  capture: { src: `/${id}.png`, src2x: `/${id}@2x.png`, width: 1280, height: 800, device: "desktop" },
});

function stateWith(screens: Screen[], edges: [string, string][]): RunState {
  const base = emptyRun();
  return {
    ...base,
    screens: Object.fromEntries(screens.map((s) => [s.id, s])),
    screenOrder: screens.map((s) => s.id),
    edges: edges.map(([from, to]) => ({ from, to, testerIds: ["t1"] })),
  };
}

describe("pathTo", () => {
  it("returns the shortest path from the entry screen", () => {
    const state = stateWith(
      [screen("home", 0), screen("a", 1), screen("b", 2), screen("c", 3), screen("long", 1), screen("goal", 4)],
      [
        ["home", "a"],
        ["a", "b"],
        ["b", "c"],
        ["c", "goal"],
        ["home", "long"],
        ["long", "goal"],
      ],
    );
    expect(pathTo(state, "goal").map((s) => s.id)).toEqual(["home", "long", "goal"]);
  });

  it("returns the entry alone for the entry screen and [] when unreachable", () => {
    const state = stateWith(
      [screen("home", 0), screen("island", 1), screen("looped", 1)],
      [
        ["home", "looped"],
        ["looped", "home"],
      ],
    );
    expect(pathTo(state, "home").map((s) => s.id)).toEqual(["home"]);
    expect(pathTo(state, "island")).toEqual([]);
  });

  it("returns [] when there is no entry screen", () => {
    const state = stateWith([screen("a", 1), screen("b", 2)], [["a", "b"]]);
    expect(pathTo(state, "b")).toEqual([]);
  });
});

describe("fixKindMeta", () => {
  it("labels known fix kinds", () => {
    expect(fixKindMeta("remove").label).toBe("Remove");
    expect(fixKindMeta("stand-out").label).toBe("Make it stand out");
  });

  it("falls back to a usable icon and label for an unknown kind", () => {
    const meta = fixKindMeta("explode" as FixKind);
    expect(meta.label).toBe("Change");
    expect(meta.icon).toBeDefined();
  });
});

describe("arrowDirection", () => {
  const key = (k: string, extra: Partial<Parameters<typeof arrowDirection>[0]> = {}) => ({
    key: k,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    target: null,
    ...extra,
  });

  it("maps ArrowLeft and ArrowRight on a neutral target", () => {
    expect(arrowDirection(key("ArrowLeft"))).toBe(-1);
    expect(arrowDirection(key("ArrowRight"))).toBe(1);
    expect(arrowDirection(key("Enter"))).toBe(0);
  });

  it("ignores modifier combinations so browser shortcuts still work", () => {
    expect(arrowDirection(key("ArrowLeft", { metaKey: true }))).toBe(0);
    expect(arrowDirection(key("ArrowLeft", { ctrlKey: true }))).toBe(0);
    expect(arrowDirection(key("ArrowRight", { altKey: true }))).toBe(0);
  });

  it("leaves text fields, sliders, editable regions and tabs alone", () => {
    const role = (value: string) => ({
      tagName: "DIV",
      getAttribute: (name: string) => (name === "role" ? value : null),
    });
    expect(arrowDirection(key("ArrowLeft", { target: { tagName: "INPUT" } }))).toBe(0);
    expect(arrowDirection(key("ArrowLeft", { target: { tagName: "TEXTAREA" } }))).toBe(0);
    expect(arrowDirection(key("ArrowRight", { target: { tagName: "SELECT" } }))).toBe(0);
    expect(arrowDirection(key("ArrowRight", { target: { tagName: "DIV", isContentEditable: true } }))).toBe(0);
    expect(arrowDirection(key("ArrowRight", { target: role("slider") }))).toBe(0);
    expect(arrowDirection(key("ArrowRight", { target: role("tab") }))).toBe(0);
    expect(arrowDirection(key("ArrowRight", { target: { tagName: "BUTTON" } }))).toBe(1);
  });
});
