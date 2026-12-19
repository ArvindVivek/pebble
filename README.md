# Pebble

Pebble casts AI testers for your website, in waves, and each one opens it in a real browser and tries to use it the way a person would. It draws each visit on a map of screens, turns what went wrong into problem cards in the tester's own words, and then helps you try a fix and see whether the same testers still hit the problem.

You can try it at [pebble-ashen-zeta.vercel.app](https://pebble-ashen-zeta.vercel.app); the **chess-lessons demo** link replays one real recorded run, about 40 seconds long, against Knight School, a small demo site with planted problems served at `/demo-target/`.

## How it works

Here we start with a URL. Pebble casts a wave of testers, each with a goal and a situation: someone reading on a tablet in bright sun, someone zoomed in, someone who knows chess. Each tester opens the page in a real browser (Playwright Chromium) and walks the site step by step, thinking out loud as they go. Every step is one call to Fireworks Nexus, which routes the call to a fast model.

As the testers move around, Pebble draws their walks on a map of screens, so you can see where each one went and where they paused. When a tester runs into trouble, Pebble turns it into a problem card with the tester's own words and a marked screenshot showing what they were looking at.

When you press **Try this fix**, Pebble applies the suggested change to a copy of the page and sends the same testers back. The verdict then tells you how many of them no longer hit that problem, and shows what anyone still complained about. If you want to feel it for yourself, **Try the page yourself** opens a live, clickable copy of the page with the fix applied. And **Copy fix for your agent** copies a ready prompt you can hand to a coding agent.

## Run it yourself

Pebble runs on Node 24. Clone the repo, install the dependencies, and install the browser for the browser tests and local live runs:

```bash
npm install
npx playwright install chromium
```

Set the environment variables you need; here are the ones Pebble reads:

| Name | What it does |
| --- | --- |
| `FIREWORKS_API_KEY` | The key Pebble uses to call Fireworks Nexus for every tester step. |
| `FIREWORKS_MODEL` | Overrides the model name; by default Pebble uses `auto`. |
| `PEBBLE_FAKE_MODEL` | Swaps in a scripted fake model for tests and offline work. |
| `PEBBLE_STORE` | Picks where the append-only run event log lives; locally it can be files. |
| `DATABASE_URL` | On Vercel, the Neon Postgres connection used for the event log (tables `pebble_events` and `pebble_captures`). |
| `PEBBLE_ALLOW_LOCAL` | Allows testing localhost URLs in development. |
| `PEBBLE_RUNS_PER_HOUR` | Sets the rate limit for live runs on any public URL. |

Then start the development server with `npm run dev` and open the printed address in your browser. To check everything before you ship, run `npm run gate`, which runs the typecheck, lint, tests, and build in one go. You can also run just the tests with `npm test`.

## How it's built

- `src/engine/` — the engine: `run.ts` handles waves and stopping, `tester.ts` runs one tester's visit, `browser.ts` opens pages and sets up situations, `marks.ts` draws numbered element marks, `findings.ts` merges reports into problems, `fix.ts` applies a fix and retests for the verdict, and `store.ts` keeps the event log.
- `src/lib/run-state.ts` — the reducer that turns events into screen state, shared by the server and the browser.
- `src/lib/fix-script.ts` — turns a fix into an injectable script.
- `src/lib/demo-session.ts` — the in-browser demo replay with realistic pacing.
- `src/components/pebble/` — the interface.
- `src/app/` — the pages and API routes.
- `fixtures/runs/demo/` — the recorded run used by the demo.
- `public/demo-target/` — Knight School, the demo site.

## Built with Fireworks Nexus

Planning research and the build waves ran as Claude Code jobs routed through Fireworks Nexus (model `auto`), each starting from a written brief, with every job's model, time, and pass usage logged. The main engine and UI waves landed on `glm-5p3`, and later fixes on `deepseek-v4p1-flash-1214-ultrafast`, typically in 8 to 20 seconds each. The running app also calls Nexus for every tester step.

Claude Code on a regular Claude plan, outside Nexus, did the planning, reviewed the work and wrote the rest of the code, including the final before and after screen.

For the recorded demo, the highlighted spots and the wording of the fixes were chosen by hand. The second visits were real: the same AI testers went back to each fixed page, and the demo replays what they reported.

## License

Pebble is released under the MIT License; see [LICENSE.md](LICENSE.md).
