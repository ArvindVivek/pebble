# Pebble: UI and experience design

Build spec for the four screens. "Dress Rehearsal" in `11-design.md` is now Pebble. Code names (`Finding`, `Tester`) stay; the words users read are listed in section 1.

## 1. Design principles

1. **The captured screen is the content.** Every view is built around real captures of the user's app. Our chrome is near-black and quiet so their (mostly light) screens glow on it.
2. **Show, then label.** Feedback is a numbered box on a capture plus one quoted line. Text budget everywhere: a slot holds at most 2 lines; a quote at most 90 characters; no paragraphs.
3. **One line through four steps.** Cast, Run, Map, Fix. The step rail in the header is the only navigation. A running state hides everything except Stop.
4. **Nothing pops, everything arrives.** Each slot exists as a skeleton in its final place before data lands. Cards fly in, lines draw, numbers tick. No element changes size after it is painted.
5. **Pebble passes its own test.** Every control works by keyboard with a visible focus ring, every text token meets 4.5:1, and color is never the only signal (status always has an icon and a word).

**Words users read** (tooltip on first contact, one line each):

| Label | Tooltip |
|---|---|
| Cast | The testers picked for your app. |
| Situation | What limits a tester, such as a phone screen or a slow connection. |
| Wave | A group of testers sent in together. |
| Problem | A place where a tester got stuck or slowed down. |
| Stuck / Slowed / Got through | Gave up here / Got confused but kept going / Reached their goal. |
| Likely still hidden | Our low estimate of problems no tester has hit yet. |
| Same testers, second visit | They saw your app once already, so this shows what changed for them. |

## 2. Tokens

Dark only. A light variant is not cheap here (captures are light, pins and glows are tuned for dark), so it is cut.

**Color** (contrast ratios computed with the WCAG formula; text needs 4.5 or more):

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `canvas` | `#08090A` | Page background | |
| `surface` | `#0F1012` | Cards, rails | |
| `raised` | `#16181C` | Hovered card, inputs, tooltips | |
| `overlay` | `#1D2025` | Menus, skeleton shimmer peak | |
| `line` | `#23262C` | Hairline borders (1px) | decorative |
| `line-strong` | `#343841` | Focused or hovered borders | decorative |
| `fg` | `#F2F3F5` | Primary text | 17.9 canvas, 17.1 surface, 16.0 raised |
| `fg-2` | `#A5ABB6` | Secondary text | 8.6 canvas, 8.2 surface, 7.7 raised |
| `fg-3` | `#8A919E` | Captions, placeholders | 6.3 canvas, 6.0 surface, 5.6 raised, 5.2 overlay |
| `accent` | `#8C9BFF` | Focus ring, links, selected, live | 7.8 canvas, 7.5 surface |
| `stuck` | `#FF5D5D` | Stuck | 6.6 canvas, 6.3 surface; 5.3 on its own 14% tint |
| `slowed` | `#FFB020` | Slowed | 10.9 canvas; 8.1 on its own 14% tint |
| `through` | `#2FD68A` | Got through, fix helped | 10.5 canvas; 7.9 on its own 14% tint |
| `on-fill` | `#08090A` | Text on any filled status, accent or white button | 6.6 on stuck, 10.9 slowed, 10.5 through, 7.8 accent, 17.9 on `fg` |

Rules: status pills are `bg-<status>/14 text-<status>`. Never white text on a filled status color (3.0 on `stuck`, fails). Anything drawn over a capture uses the **annotation pill**: `#0B0C0E` at 92% opacity, white text. Worst case is a white page: 16.5:1.

**Stone tints** (pebble avatars and trails only, never status): phone `#8FC7F2`, hurry `#F2A98F`, new `#F2C8E0`, zoomed `#C3B5F0`, slow `#D8CBA8`, keyboard `#9ADBD0`, sunlight `#F0DE8C`, knows `#C2C7D0`. All are 9.8:1 or more on `surface`. Tints are pastel, status colors are vivid, so the two never read as each other.

**Type.** Geist and Geist Mono from Google Fonts via `next/font/google`. Mono, with `tabular-nums`, for every number, URL and step count.

| Token | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 44 / 48 | 600 | -0.03em | Paste screen headline only |
| `title` | 24 / 30 | 600 | -0.02em | Problem title, big counters |
| `heading` | 16 / 22 | 600 | -0.01em | Card titles, roles |
| `body` | 14 / 20 | 400 | 0 | Default |
| `label` | 13 / 18 | 500 | 0 | Buttons, chips, quotes on captures |
| `caption` | 12 / 16 | 500 | 0 | Meta, paths |
| `micro` | 11 / 14 | 500 | 0.06em, uppercase | Section labels only |

**Spacing** 4, 8, 12, 16, 24, 32, 48, 64 (Tailwind defaults 1 to 16). **Radius** chip 6, card 10, panel 14, pill 999. **Captures** always sit in a browser frame: radius 8, 1px `line`, 20px top bar with three 6px `line-strong` dots.

**Backgrounds.** Map and run screens: dot grid, `radial-gradient(#FFFFFF0D 1px, transparent 1px)` at 24px. Paste screen: one soft spotlight, `radial-gradient(60% 50% at 50% 0%, #8C9BFF1F, transparent)`.

**Motion.** Respect `prefers-reduced-motion`: fades only, no travel.

| Token | Value | Use |
|---|---|---|
| `tap` | 120ms `ease-out` | Hover, press |
| `in` | 200ms `out-expo` | Fade or scale in, frame crossfade |
| `fly` | 320ms `out-expo`, 60ms stagger | Card or pin flying to its slot |
| `draw` | 600ms `smooth` per segment | Map lines and trails (`stroke-dashoffset`) |
| `wipe` | 900ms `smooth` | Before and after wipe |
| `tick` | 400ms `out-expo` | Counter digit roll |
| `pin` | spring, stiffness 500, damping 28 | Pin drop, badge flip |

**Tailwind theme** (v4, paste into `app/globals.css`; on v3 put the same names under `theme.extend`):

```css
@import "tailwindcss";

@theme {
  --color-canvas: #08090A;   --color-surface: #0F1012;
  --color-raised: #16181C;   --color-overlay: #1D2025;
  --color-line: #23262C;     --color-line-strong: #343841;
  --color-fg: #F2F3F5;       --color-fg-2: #A5ABB6;      --color-fg-3: #8A919E;
  --color-accent: #8C9BFF;   --color-on-fill: #08090A;
  --color-stuck: #FF5D5D;    --color-slowed: #FFB020;    --color-through: #2FD68A;
  --color-stone-phone: #8FC7F2;    --color-stone-hurry: #F2A98F;
  --color-stone-new: #F2C8E0;      --color-stone-zoomed: #C3B5F0;
  --color-stone-slow: #D8CBA8;     --color-stone-keyboard: #9ADBD0;
  --color-stone-sunlight: #F0DE8C; --color-stone-knows: #C2C7D0;
  --font-sans: var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-geist-mono), ui-monospace, monospace;
  --text-display: 2.75rem;  --text-display--line-height: 3rem;
  --text-display--letter-spacing: -0.03em;  --text-display--font-weight: 600;
  --text-title: 1.5rem;     --text-title--line-height: 1.875rem;
  --text-title--letter-spacing: -0.02em;    --text-title--font-weight: 600;
  --text-heading: 1rem;     --text-heading--line-height: 1.375rem;
  --text-heading--letter-spacing: -0.01em;  --text-heading--font-weight: 600;
  --text-body: 0.875rem;    --text-body--line-height: 1.25rem;
  --text-label: 0.8125rem;  --text-label--line-height: 1.125rem;  --text-label--font-weight: 500;
  --text-caption: 0.75rem;  --text-caption--line-height: 1rem;    --text-caption--font-weight: 500;
  --text-micro: 0.6875rem;  --text-micro--line-height: 0.875rem;
  --text-micro--letter-spacing: 0.06em;     --text-micro--font-weight: 500;
  --radius-chip: 6px;  --radius-card: 10px;  --radius-panel: 14px;
  --shadow-card: inset 0 1px 0 #FFFFFF0A, 0 8px 24px #00000066;
  --shadow-lift: inset 0 1px 0 #FFFFFF14, 0 16px 48px #00000099;
  --shadow-glow-stuck: 0 0 0 1px #FF5D5D66, 0 0 24px #FF5D5D40;
  --shadow-glow-slowed: 0 0 0 1px #FFB02066, 0 0 24px #FFB02040;
  --shadow-glow-through: 0 0 0 1px #2FD68A66, 0 0 24px #2FD68A40;
  --shadow-glow-accent: 0 0 0 1px #8C9BFF66, 0 0 24px #8C9BFF40;
  --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-smooth: cubic-bezier(0.65, 0, 0.35, 1);
  --animate-shimmer: shimmer 1.6s linear infinite;
  --animate-pulse-live: pulse-live 1.4s var(--ease-smooth) infinite;
  @keyframes shimmer { to { background-position: -200% 0; } }
  @keyframes pulse-live { 50% { opacity: 0.35; } }
}

:root {
  --dur-tap: 120ms; --dur-in: 200ms; --dur-fly: 320ms;
  --dur-draw: 600ms; --dur-wipe: 900ms; --dur-tick: 400ms;
}
body { background: var(--color-canvas); color: var(--color-fg); }
:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
```

**Crispness.** Playwright captures at `deviceScaleFactor: 2` (desktop 1280x800, phone 390x844). Every `<img>` has `width`, `height`, and a 1x/2x `srcSet`. A new frame replaces the old one only after `img.decode()` resolves, then crossfades over `in`. Avatars, pins and lines are inline SVG. Never CSS-scale a container that holds text.

**Supported viewports.** 1280x720, 1440x900, 1920x1080. Below 1024px wide: run grid goes to 2 columns, the map becomes Lanes (section 7), the fix view stacks. Every text slot has a fixed line clamp, so a long role or URL truncates with an ellipsis and never grows its box.

## 3. Screens

`RunHeader` (56px) sits on top of screens b, c and d.

### (a) Paste link: `/`

```
+--------------------------------------------------------------------------------+
| (pebble) Pebble                                                                 |
|                                                                                 |
|                     Can people actually use your app?                           |
|             Paste a link. A cast of AI testers will try it for real.            |
|                                                                                 |
|        +--------------------------------------------------------+               |
|        | [Link2]  https://your-app.com                 [ Test it ] |            |
|        +--------------------------------------------------------+               |
|        [ What is it for? One sentence (optional)                 ]              |
|                                                                                 |
|        (o)  (o)  (o)  (o)  (o)  (o)  (o)  (o)    eight pebbles, slow drift      |
|        Phone Hurry New  Zoom Slow Keys Sun  Knows                               |
|                                                                                 |
|        Try an example:  [ chess-lessons demo ]                                  |
+--------------------------------------------------------------------------------+
```

Elements: wordmark; `display` headline; one `body` line in `fg-2`; URL input (56px high, mono, autofocus, paste submits on Enter); white primary button (`bg-fg text-on-fill`); optional purpose input; the eight situation pebbles with icon and label (hover shows the Situation tooltip); one example chip.

| State | Behavior |
|---|---|
| Empty | Button disabled at 40% opacity. Pebbles drift 4px on a 6s loop. |
| Typing | Button enables when the text parses as a URL. `localhost` is allowed. |
| Loading | On submit the input locks, the button shows `LoaderCircle`, and the input morphs (shared layout, `fly`) into the header URL chip of screen b. No intermediate page. |
| Error | Inline under the input, `stuck` text with `TriangleAlert`: "We could not open that link. Check that it is public and try again." The input keeps its value. Details go to the console. |

### (b) Casting and live run: `/run/[id]` while running

Blocking. The whole screen belongs to the run; the only control is Stop.

```
+--------------------------------------------------------------------------------+
| (p) Pebble  [fav] chess-lessons.app   1 Cast -(2 Run)- 3 Map - 4 Fix  02:14 [Stop] |
+--------------------------------------------------------------------------------+
| WAVE 2  ** **** ....   Testers 12   Screens 7   Problems 5   Likely still hidden 2+ |
|                                                                                 |
| +----------------+ +----------------+ +----------------+ +----------------+     |
| | . . .          | | . . .          | | . . .          | | . . .   STUCK  |     |
| | [live browser] | | [live browser] | |  [phone frame] | | [frozen frame] |     |
| |        (>)     | |                | |                | |    (red glow)  |     |
| | "Where do I    | | "Found the     | |                | | "Nothing here  |     |
| |  start?"       | |  lessons list" | |                | |  to tap"       |     |
| +----------------+ +----------------+ +----------------+ +----------------+     |
| (o) Parent         (o) Club player    (o) First-timer    (o) Teacher           |
| [phone][timer]     [grad cap]         [sprout]           [keyboard]            |
| o o o * . .        o o * . . .        o * . . . .        o o o o x             |
|                                                                                 |
| +----------------+ +----------------+ +- - - - - - - - + +- - - - - - - - +     |
| |   (row 2)      | |                | :   skeleton     : :   skeleton     :     |
|                                                                                 |
| FINISHED  (o)(o)(o)(o)(o)(o)     4 got through   1 slowed   1 stuck             |
+--------------------------------------------------------------------------------+
```

Elements: `RunHeader`; `WaveCounter`; a fixed 4x2 grid of `TesterCard` (variant `live`), eight because eight browsers run at once; the Finished shelf, where done testers land as pebbles with a status ring.

Each live card: capture in a browser frame (phone testers show a phone frame centered in the same box), pointer dot with a click ripple, one-line thought on an annotation pill at the bottom of the frame, pebble, role (1 line), situation icons, step dots.

| State | Behavior |
|---|---|
| Casting (first seconds) | The app's first capture appears large in the center with a slow scan line. Check chips light up beside it one at a time ("No phone layout", "3 unexplained words", "Heavy page"). The eight grid slots are already there as dashed skeletons. Then the capture shrinks away and cards fly from it to their slots (`fly`, 60ms stagger). Each card's first tooltip gives the reason it was cast. |
| Loading (slot) | Dashed outline, shimmer on the frame area, in final size. |
| Streaming | Frames crossfade. Step dots fill. Counters tick. When a tester finishes, the card holds for 1.2s, then its pebble flies to the Finished shelf and the next tester flies into the same slot. |
| Stuck | Card gets `shadow-glow-stuck`, the frame freezes on the screen that lost them, a `STUCK` pill appears, the thought becomes their quote. Holds 2.5s before moving to the shelf. A new problem also bumps the Problems counter with a pin that flies from the card to the counter. |
| Wave end | Wave pips fill. One line under the counter for 3s: "Wave 2 found 3 new problems." |
| Done | Counter shows why it stopped ("Wave 4 found nothing new"). After 1.5s the screen moves to the map on its own. Stop does the same with what was found so far. |
| Error | One browser fails: card turns `fg-3`, label "Left early", not counted. Stream drops: header pill "Reconnecting", cards keep their last frame at 60% opacity. Every browser fails: full-screen fallback with the pebble mark, "The testers could not get in.", and Try again. |

### (c) The map: `/run/[id]` when done

```
+--------------------------------------------------------------------------------+
| (p) Pebble  [fav] chess-lessons.app   1 Cast - 2 Run -(3 Map)- 4 Fix   [Replay]    |
+--------------------------------------------------------------------------------+
| CAST 14        |                                                                |
| (o) Parent   x |   +--------+        +--------+ (1)     +--------+              |
| (o) Club     v |   | Home   |========| Lessons|=========| Lesson2|(2)(3)        |
| (o) First    x |   | [cap]  |===     | [cap]  |         | [cap]  |              |
| (o) Teacher  ~ |   +--------+   \\   +--------+         +--------+              |
| (o) ...        |   (o)(o)(o)+11  \\  (o)(o)+7           (o)(o)+4                |
|                |                  \\ +--------+         +--------+              |
| 4 stuck        |                   ==| Sign up|---------| Done   |              |
| 2 slowed       |                     | [cap]  |(4)      | [cap]  |              |
| 8 got through  |                     +--------+         +--------+              |
+----------------+----------------------------------------------------------------+
| PROBLEMS 5   [(2) crop | Start button hard to see | (o)(o)(o) 3 stuck ] [(1)..] > |
+--------------------------------------------------------------------------------+
```

Elements: cast rail (240px, `TesterCard` variant `row`, sorted stuck, slowed, through); the map stage on the dot grid; the problems strip (120px, horizontal cards sorted by testers affected: cropped capture of the problem area, pin number, 5-word title, pebbles, count).

**Library choice: hand-rolled, not React Flow.** Nodes are absolutely placed HTML cards over one SVG layer for lines. The map is at most 12 nodes in fixed columns, so React Flow's pan, zoom and drag buy nothing, while the parts that make the map impressive (lines weighted by tester count, trails that draw in sequence, pins that drop) would all be custom edge code fighting its renderer and stylesheet. No new dependency, and the film gets a fixed, repeatable frame.

**Map layout** (one pure function): column is the shortest number of steps from the entry screen; row order is first-visit time. `ScreenNode` is a capture thumbnail (16:10) plus a 34px footer with title and visitor pebbles. Node width is the largest of 208, 176 or 144 that fits the stage; column gap 96, row gap 28. Show at most 12 screens; the least-visited fold into one "+N more screens" node. Lines are cubic curves from right edge to left edge, `line-strong`, width `1.5 + 0.75 x testers` (capped at 8 testers). Links back to an earlier column are dashed arcs at 40% opacity. `FindingPin`s sit on the node's top-right corner.

| State | Behavior |
|---|---|
| Loading | Ghost nodes (dashed, shimmer) at their final positions; no lines yet. |
| Arriving | Nodes fade in column by column (`in`, 80ms per column), lines draw (`draw`), pins drop (`pin`, stagger 90ms), rail and strip cards fly in. About 2.5s in total. Replay runs it again. |
| Idle | Hover or focus a tester: their trail redraws in their stone tint (2.5px) and everything else dims to 35%. Hover a pin: its strip card lifts and the testers who hit it light up in the rail. |
| Open a problem | Click a pin or strip card: the node's capture grows (shared layout) into the big capture of screen d. |
| After a fix | The pin turns `through` with a `Check`; the strip card shows the verdict badge. |
| Empty | No problems: the map still shows, the strip reads "Nobody got stuck." with a `through` pebble. One screen only: a single centered node with its pins. |
| Error | Map data missing: fall back to Lanes (section 7) from the same data; if that also fails, the themed fallback with Try again. |

### (d) Problem and fix: `/run/[id]/problem/[n]`

```
+--------------------------------------------------------------------------------+
| (p) Pebble  [fav] chess-lessons.app   1 Cast - 2 Run - 3 Map -(4 Fix)   [<- Map]   |
+--------------------------------------------------------------------------------+
|  BEFORE        <|>        AFTER      [Their view]   | (2) Start button is hard   |
| +------------------------+----------------------+   |     to see                 |
| | captured screen        |  fixed copy          |   | [3 stuck] [1 slowed]       |
| |   +----------+         |   +-------------+    |   | /lesson/2                  |
| |   |(2)       | "Is this|   | changed     |    |   |                            |
| |   +----------+  a link?"   +-------------+    |   | WHO HIT IT                 |
| |        (x) tapped here |                      |   | (o) Parent  "Is this a.."  |
| |                        |                      |   | (o) First   "Nothing to.." |
| +------------------------+----------------------+   | (o) Teacher "Tab skips it" |
|  [s1] [s2] [s3*] [s4]   the steps that led here     |                            |
|                                                     | SUGGESTED FIX [Highlighter]|
|                                                     | Make "Start lesson" stand  |
|                                                     | out                        |
|                                                     | [ Try this fix ]           |
|                                                     |                            |
|                                                     | SAME TESTERS, SECOND VISIT |
|                                                     | (o)v  (o)v  (o)v  (o)~     |
|                                                     | [HELPED] 3 of 4 got through|
|                                                     | [Copy fix for your agent]  |
+--------------------------------------------------------------------------------+
```

Elements, left (about 68%): `FixCompare` holding the capture with its `AnnotationLayer`; the wipe handle (`ChevronsLeftRight`, a real slider: arrow keys move 5%); Before and After tags; a step strip of small `ScreenNode`s for the path that led here. Right (about 32%, `surface`): pin number and title (`title`, 2 lines), outcome pills, page path, "Who hit it" rows (pebble, role, one quote each, 3 shown then "+2"), the fix card (kind icon, one line, primary button), the verdict strip, the copy button. Previous and next problem with the left and right arrow keys.

**Annotations** (always on annotation pills, positions as fractions of the capture):
- **Box**: 2px outline in the status color with a numbered tag at its top-left; everything outside the active box dims 35% (spotlight).
- **Tap**: 14px ring with a cross where a tester clicked and nothing happened.
- **Note**: a quote from a tester, `label` size, with their 20px pebble. Placed to the right of its box if the box ends before 60% of the width, else left; flips below when near the top.
- After side: the changed element gets a `through` outline and a "Changed" tag.

| State | Behavior |
|---|---|
| Loading | Capture frame and right column as skeletons in final layout. |
| Idle | Before only, full width, annotations drop in (`pin`). The After half does not exist yet; the fix card's button is the one bright thing on the screen. |
| Applying | "Try this fix" was pressed. The capture splits; the After half shimmers. Blocking: Map, previous and next hide, only Stop shows. |
| Retesting | The After capture wipes in from the right (`wipe`) and rests at 50%. Verdict pebbles appear as skeleton rings, then each flips (`pin`) from its old outcome to the new one as that tester finishes. The summary counter ticks. |
| Done | Summary `VerdictBadge`: Helped, No clear difference, or Made it worse. A tester who is still stuck stays visibly `stuck`; we do not hide it. Copy button enables. |
| Cannot be tried | Fix kinds `add`, `change` and `ask`: no After half, a pill "Idea, not tested", and only the copy button. |
| Error | "We could not try this change on a copy. The suggestion still stands." Copy button stays. Details go to the console. |

## 4. Component inventory

Fifteen files in `components/pebble/`. Builders code against these props; none of them fetches data.

```ts
// types.ts
export type SituationId =
  | "phone" | "hurry" | "new" | "zoomed" | "slow" | "keyboard" | "sunlight" | "knows";
export type Outcome = "stuck" | "slowed" | "through";
export type TesterStatus = "queued" | "running" | Outcome | "left"; // left: browser failed, not counted
export type FixKind = "remove" | "reword" | "stand-out" | "change" | "add" | "ask";
export type Verdict = "helped" | "no-difference" | "worse" | "untested";
/** Fractions (0 to 1) of the capture's width and height. */
export interface Rect { x: number; y: number; w: number; h: number }
export interface Capture {
  src: string; src2x: string; width: number; height: number; device: "desktop" | "phone";
}
export interface Tester {
  id: string; seed: string;          // seed draws the pebble
  role: string;                      // 1 line, e.g. "Parent"
  goal: string;                      // 2 lines max
  situations: [SituationId] | [SituationId, SituationId];
  wave: number; castReason: string;  // "This page has no phone layout"
}
export interface Screen { id: string; title: string; path: string; capture: Capture; depth: number }
export interface Edge { from: string; to: string; testerIds: string[] }
export interface Annotation {
  id: string; kind: "box" | "tap" | "note"; rect: Rect;
  index?: number; text?: string; testerId?: string;
}
export interface Finding {
  id: string; index: number; title: string; screenId: string; severity: "stuck" | "slowed";
  testerIds: string[]; annotations: Annotation[]; quotes: { testerId: string; text: string }[];
  fix: { kind: FixKind; text: string; testable: boolean };
}

// PebbleAvatar.tsx
export interface PebbleAvatarProps {
  seed: string; situations: Tester["situations"]; size: 20 | 28 | 40 | 64; status?: TesterStatus;
}
// TesterCard.tsx
export interface TesterCardProps {
  tester: Tester; status: TesterStatus;
  variant: "live" | "row" | "quote";           // run grid | cast rail | "who hit it"
  frame?: Capture;                              // live only; undefined renders the skeleton
  pointer?: { x: number; y: number; clicked: boolean };
  thought?: string;                             // live: 1 line, 60 chars
  quote?: string;                               // quote: 1 line
  step?: number; maxSteps?: number;
  highlighted?: boolean; dimmed?: boolean;
  onHover?: (id: string | null) => void; onSelect?: (id: string) => void;
}
// ScreenNode.tsx
export interface ScreenNodeProps {
  screen: Screen; width: 208 | 176 | 144 | 96;  // 96 is the step strip on screen d
  visitors: Tester[];                           // first 3 drawn, then "+N"
  pins: FindingPinProps[];
  state: "ghost" | "ready" | "dimmed" | "active";
  onOpen?: (screenId: string) => void;
}
// FindingPin.tsx (a <button>, aria-label "Problem 2: 3 stuck")
export interface FindingPinProps {
  index: number; severity: "stuck" | "slowed"; count: number;
  fixed?: boolean; size?: "sm" | "md"; selected?: boolean; onClick?: () => void;
}
// AnnotationLayer.tsx (absolutely fills its capture; draws SVG boxes and HTML pills)
export interface AnnotationLayerProps {
  capture: Capture; annotations: Annotation[]; testers: Record<string, Tester>;
  tone: "problem" | "fixed"; activeId?: string; spotlight?: boolean;
  onSelect?: (id: string) => void;
}
// FixCompare.tsx
export interface FixCompareProps {
  before: Capture; beforeAnnotations: Annotation[];
  after?: Capture; afterAnnotations?: Annotation[];
  testers: Record<string, Tester>;
  state: "loading" | "idle" | "applying" | "ready" | "untestable" | "error";
  position: number;                             // 0 to 1, share of width showing Before
  onPositionChange: (p: number) => void;
  autoWipe?: boolean;                           // play the wipe once when `after` arrives
}
// VerdictBadge.tsx
export type VerdictBadgeProps =
  | { kind: "tester"; before: Outcome; after?: Outcome }          // undefined: skeleton ring
  | { kind: "summary"; verdict: Verdict; through: number; total: number };
// WaveCounter.tsx (every number renders through TickNumber)
export interface WaveCounterProps {
  wave: number; wavesDone: number; testers: number; screens: number; problems: number;
  newThisWave: number; hiddenEstimate: number | null;             // null: not known yet, show a dash
  state: "casting" | "running" | "stopped"; stopReason?: string;
}
// RunHeader.tsx
export interface RunHeaderProps {
  appUrl: string; faviconSrc?: string; step: 1 | 2 | 3 | 4; elapsedMs?: number;
  mode: "blocking" | "review";                  // blocking: only Stop is shown
  connection: "live" | "reconnecting";
  onStop?: () => void; onBack?: () => void; onReplay?: () => void;
}
// Also: TickNumber { value: number; suffix?: string }, MapStage { screens; edges; testers;
// findings; highlightTesterId; onOpenFinding; replayKey }, ProblemCard { finding; testers;
// verdict?; onOpen }, Skeleton { className }, Tip { label; children }.
```

**What the UI needs from the run stream** (event names are the backend's call; this is the minimum set): tester cast (with reason), tester frame (capture, pointer, thought, step), tester finished (outcome), wave finished (new problems, hidden estimate), problem added, run finished (screens, edges, reason), fix applied (after capture, changed rect), retest result (tester, outcome), fix verdict.

## 5. Iconography and tester identity

All icons from `lucide-react`, 16px in chips and 20px in buttons, stroke 1.75. Names checked against lucide-react 1.88.

| Situation | Icon | | Meaning | Icon |
|---|---|---|---|---|
| On a phone | `Smartphone` | | Stuck | `OctagonX` |
| In a hurry | `Timer` | | Slowed | `TriangleAlert` |
| New to this | `Sprout` | | Got through | `CircleCheck` |
| Zoomed in | `ZoomIn` | | Running / queued | `LoaderCircle` / `CircleDashed` |
| Slow connection | `WifiLow` | | Left early | `Unplug` |
| Keyboard only | `Keyboard` | | Fix: remove / reword | `EyeOff` / `PenLine` |
| Bright sunlight | `Sun` | | Fix: stand out / change | `Highlighter` / `Replace` |
| Knows it | `GraduationCap` | | Fix: add / ask | `SquarePlus` / `MessageCircleQuestion` |

Other: `Link2` (URL field), `Square` (Stop), `RotateCcw` (Replay), `ArrowLeft` (Map), `ChevronsLeftRight` (wipe handle), `Eye` (Their view), `MousePointer2` (pointer), `Copy` then `Check` (copy), `Lightbulb` (Idea, not tested).

**Pebble avatars.** Testers are stones, not faces: no age, gender or portrait is ever implied. `PebbleAvatar` is one inline SVG drawn from `seed`:

1. **Shape.** Seven points around a circle, each at radius `R x (0.78 to 1.0)` with up to 8 degrees of angle jitter, joined as a closed smooth curve (Catmull-Rom to cubic Bezier). Then stretch the width by 1.0 to 1.15 and rotate by a seeded angle. Every tester gets a different, stable stone.
2. **Color.** A linear gradient of the first situation's stone tint, from 12% lighter at top-left to 25% darker at bottom-right. A soft white 25% highlight arc at top-left and two or three 12% black speckles (40px and up only).
3. **Second situation.** A diagonal band in the second tint, clipped to the shape, like a vein in a stone.
4. **Status.** A 2px ring in the status color with a 2px gap, plus the status icon at 40px and up. `running` pulses the ring with `pulse-live`.

The pebble always travels with the role name and situation icons; at 20px (on notes and trails) the tooltip carries them. The wordmark uses the `knows` pebble with a fixed seed.

## 6. The signature moment and camera beats

**The signature moment: the cast comes back.** On screen d the user presses "Try this fix". The After copy wipes across the captured screen, the red box becomes a green "Changed" outline, and in the verdict strip the same pebbles that got stuck flip one by one from red to green while the counter ticks to "3 of 4 got through". One pebble stays amber. The camera holds here for four full seconds with the cursor still. It is the whole product in one frame: a real screen, a real fix, the same testers, and an honest result.

Record one continuous take at 1440x900, device pixel ratio 2. Keep the cursor out of the capture area unless it is acting.

| Time | Beat | Hold on |
|---|---|---|
| 0:12 | Paste the link, press Enter. The field becomes the header chip. | The morph |
| 0:20 | Casting: the app's own screen, check chips light up, cards deal out. | The deal |
| 0:35 | Live room: eight browsers move. One card glows red and freezes. Counters tick. (Speed ramp allowed here, labeled.) | The first red card |
| 1:10 | The map assembles: nodes, lines, pins. Hover one pebble to light its trail. | Pins dropping |
| 1:35 | Click the biggest pin. The node grows into the annotated capture. | Box and quotes |
| 1:55 | Press "Try this fix". Wipe, flips, counter. | **Signature: 4 seconds, no cursor** |
| 2:20 | Copy the fix. Back to the map: that pin is now green. | The green pin |

For a clean take, the Replay button on the map and `autoWipe` on `FixCompare` let each beat be triggered on cue. A recorded run (see "Record once, replay forever" in `11-design.md`) must drive all four screens at real timing.

## 7. What to cut first

In this order. Each cut leaves the flow whole.

1. **"Their view" toggle** on screen d.
2. **Step strip** under the capture on screen d.
3. **Pointer dot and click ripple** on live cards (frames alone still read as live).
4. **Casting checks sequence**: skip the scan and chips; cards deal straight into the grid.
5. **Per-tester trail highlight** on the map; keep the weighted lines and pins.
6. **Shared-layout morphs** (input to header chip, node to big capture): use a 200ms fade.
7. **The map itself, replaced by Lanes**: one row per tester, their screens left to right as small `ScreenNode`s joined by a line, pins on the screen where they stopped. Same components, no layout math, and it does not depend on the backend recognizing that two visits were the same screen. Build Lanes first if screen identity is not solid by the end of day one.

**Never cut:** annotations on real captures, the before and after wipe, the verdict flip with ticking counter, skeletons in final layout, and the blocking run state.
