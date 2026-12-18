/**
 * Deterministic stand-in for the vision model, used whenever PEBBLE_FAKE_MODEL=1.
 * It never touches the network: it reads the prompt (system text plus text parts)
 * and answers from the schema name. Tests and the recorded demo rely on it being
 * fully deterministic, so it must not use time, randomness or network state.
 */

interface Parts {
  system: string;
  parts: (string | { png: Buffer })[];
}

type Situation = "phone" | "hurry" | "new" | "zoomed" | "slow" | "keyboard" | "sunlight" | "knows";

function textOf(p: Parts): string {
  return [p.system, ...p.parts.map((x) => (typeof x === "string" ? x : "[screenshot]"))].join("\n");
}

function parseElements(text: string): { n: number; role: string; label: string }[] {
  const out: { n: number; role: string; label: string }[] = [];
  for (const m of text.matchAll(/^(\d+)\. ([a-z]+) "([^"]*)"$/gm)) {
    out.push({ n: Number(m[1]), role: m[2], label: m[3] });
  }
  return out;
}

function goalWords(text: string): string[] {
  const goal = text.match(/^Goal: (.*)$/m)?.[1] ?? "";
  return goal
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4)
    .slice(0, 6);
}

/** The fake tester step: click toward the goal, report one problem on the second screen, finish on step 3. */
function fakeTesterStep(p: Parts): Record<string, unknown> {
  const text = textOf(p);
  const step = Number(text.match(/Step (\d+) of \d+/)?.[1] ?? 1);
  const elements = parseElements(text);
  const words = goalWords(text);
  const goalWord = words[0] ?? "start";
  const secondWord = words[1] ?? words[0] ?? "start";
  const saw = elements.slice(0, 2).map((e) => e.label || `a ${e.role}`);

  if (elements.length === 0) {
    // Nothing on screen worth acting on: give up and say why.
    return {
      saw: ["an empty page"],
      expect: "stays here",
      action: { kind: "leave" },
      thought: "There is nothing here I can use.",
      problem: {
        title: "Nothing to tap on this page",
        severity: "stuck",
        quote: "The page looks empty to me.",
        fixKind: "add",
        fixText: "Add a clear way forward on this page.",
      },
    };
  }

  const goalMatches = elements.filter((e) =>
    words.some((w) => e.label.toLowerCase().includes(w)),
  );
  const pick = goalMatches[0] ?? elements[0];
  const expectFor = (role: string) => (role.includes("link") || role === "a" ? "new page" : "new content");

  if (step <= 1) {
    return {
      saw,
      expect: expectFor(pick.role),
      action: { kind: "click", target: pick.n },
      thought: `I am looking for ${goalWord}.`,
    };
  }

  if (step === 2) {
    const secondPick = goalMatches[1] ?? goalMatches[0] ?? elements[elements.length - 1];
    return {
      saw,
      expect: expectFor(secondPick.role),
      action: { kind: "click", target: secondPick.n },
      thought: `I will try ${secondWord} here.`,
      problem: {
        title: `Hard to find ${goalWord} here`,
        severity: "slowed",
        target: pick.n,
        quote: "I am not sure where to click next.",
        fixKind: "stand-out",
        fixText: `Make the ${pick.label || "main"} control stand out.`,
      },
    };
  }

  return {
    saw,
    expect: "stays here",
    action: { kind: "done" },
    thought: "I found what I came for.",
  };
}

/** The fake casting wave: four testers shaped by the flagged checks, one of them unhindered. */
function fakeCastingWave(p: Parts): Record<string, unknown> {
  const text = textOf(p);
  const wave = Number(text.match(/^Wave (\d+)\./m)?.[1] ?? 1);
  const pageTitle = text.match(/^Page title: (.*)$/m)?.[1] ?? "this site";
  const flagged: Record<string, boolean> = {};
  for (const m of text.matchAll(/^check: ([a-z-]+) (flagged|ok)$/gm)) {
    flagged[m[1]] = m[2] === "flagged";
  }
  const problems = [...text.matchAll(/^problem: (.+)$/gm)].map((m) => m[1]);

  // Map each flagged check to the situation it argues for.
  const byCheck: Record<string, Situation> = {
    "phone-layout": "phone",
    "unexplained-words": "new",
    "page-weight": "slow",
    "tab-reach": "keyboard",
    contrast: "zoomed",
  };
  const supported = (Object.keys(byCheck) as string[]).filter((c) => flagged[c]).map((c) => byCheck[c]);

  const reasonFor: Record<string, string> = {
    phone: "This page has no phone layout",
    slow: "This page is heavy to load",
    keyboard: "Some controls need the keyboard here",
    zoomed: "This page has low contrast text",
    new: "This page uses unexplained words",
    hurry: "Most visitors are in a hurry",
    knows: "Knows this kind of app already",
    sunlight: "Often read outside in the sun",
  };

  const roles =
    wave === 1
      ? ["First-time visitor", "Busy parent", "Club regular", "Curious teacher"]
      : ["Returning visitor", "Careful shopper", "Support reader", "Casual browser"];

  const situationsFor: Situation[][] = [
    ["knows"], // the unhindered tester every wave must include
    supported.slice(0, 1).length ? [supported[0], "hurry"] : ["hurry"],
    supported.slice(1, 2).length ? [supported[1]] : ["new"],
    supported.slice(2, 3).length ? [supported[2], "slow"] : ["phone", "hurry"],
  ];

  const goalFor = (role: string): string => {
    const verb = role.includes("parent") ? "Find something suitable for a child on" : "Get started with";
    return `${verb} ${pageTitle} and reach the main task`;
  };

  const testers = roles.map((role, i) => ({
    role,
    goal: goalFor(role),
    situations: situationsFor[i],
    castReason:
      wave > 1 && problems[i]
        ? `Close to the problem: ${problems[i].replace(/\s*\(.*\)$/, "")}`
        : reasonFor[situationsFor[i][0]] ?? "A fresh pair of eyes helps",
  }));

  return { testers };
}

/** Build a fake answer for any schema name. Unknown names get an empty object. */
export function fakeReply(schemaName: string, p: Parts): unknown {
  switch (schemaName) {
    case "tester-step":
      return fakeTesterStep(p);
    case "casting-wave":
      return fakeCastingWave(p);
    default:
      return {};
  }
}

export const FAKE_MODEL_NAME = "fake-model";
