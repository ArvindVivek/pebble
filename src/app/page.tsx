"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Link2, LoaderCircle, TriangleAlert } from "lucide-react";
import { PebbleAvatar } from "@/components/pebble/PebbleAvatar";
import { SITUATIONS, SITUATION_ORDER } from "@/components/pebble/situations";
import { Tip } from "@/components/pebble/Tip";
import type { StartRunResponse } from "@/contracts/run";

export function parseUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  // A scheme needs "://"; otherwise "example.com:8080" looks like one and fails.
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Screen (a): paste a link, meet the cast. */
export default function PasteScreen() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [url, setUrl] = useState("");
  const [purpose, setPurpose] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = parseUrl(url);
  const canSubmit = Boolean(parsed) && !loading;

  const submit = async () => {
    if (!parsed || loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: parsed, purpose: purpose.trim() || undefined }),
      });
      if (!response.ok) {
        // The server's refusals (busy, private address, not a link) are written
        // for people, so show them; anything else gets the generic line.
        const refusal = (await response.json().catch(() => null)) as { error?: unknown } | null;
        console.error(`pebble: POST /api/runs returned ${response.status}`, refusal);
        setError(
          (response.status === 400 || response.status === 429) && typeof refusal?.error === "string"
            ? refusal.error
            : "We could not start the testers. Please try again.",
        );
        setLoading(false);
        return;
      }
      const body = (await response.json()) as StartRunResponse;
      router.push(`/run/${body.runId}`);
    } catch (cause) {
      console.error("pebble: could not start a run", cause);
      setError("We could not start the testers. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="bg-spotlight flex min-h-screen flex-1 flex-col items-center px-6 pt-[14vh]">
      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="flex w-full max-w-xl flex-col items-center gap-8"
      >
        <div className="flex items-center gap-2.5">
          <PebbleAvatar seed="pebble" situations={["knows"]} size={28} />
          <span className="text-heading font-semibold tracking-tight">Pebble</span>
        </div>

        <div className="text-center">
          <h1 className="text-display">Can people actually use your app?</h1>
          <p className="pt-3 text-body text-fg-2">Paste a link. A cast of AI testers will try it for real.</p>
        </div>

        <form
          className="flex w-full flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div
            className={`flex h-14 items-center gap-3 rounded-card border bg-raised px-4 transition-colors duration-[120ms] ${
              error ? "border-stuck/60" : parsed ? "border-line-strong" : "border-line"
            }`}
          >
            <Link2 size={16} strokeWidth={1.75} className="shrink-0 text-fg-3" aria-hidden="true" />
            <input
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(null);
              }}
              disabled={loading}
              autoFocus
              inputMode="url"
              spellCheck={false}
              placeholder="https://your-app.com"
              aria-label="Your app's URL"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "url-error" : undefined}
              className="nums min-w-0 flex-1 bg-transparent text-body text-fg placeholder:text-fg-3 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex h-10 shrink-0 items-center gap-2 rounded-chip bg-fg px-4 text-label font-semibold text-on-fill transition-all duration-[120ms] hover:opacity-90 focus-visible:outline-offset-4 disabled:opacity-40"
            >
              {loading ? (
                <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
              ) : null}
              {loading ? "Casting…" : "Test it"}
            </button>
          </div>

          {error && (
            <motion.p
              id="url-error"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="flex items-center gap-2 text-label text-stuck"
            >
              <TriangleAlert size={14} strokeWidth={1.75} aria-hidden="true" />
              {error}
            </motion.p>
          )}

          <input
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            disabled={loading}
            placeholder="What is it for? One sentence (optional)"
            aria-label="What the app is for"
            className="h-11 rounded-card border border-line bg-transparent px-4 text-body text-fg placeholder:text-fg-3 focus:border-line-strong focus:outline-none disabled:opacity-60"
          />
        </form>

        <div
          role="group"
          className="grid w-full grid-cols-4 items-start justify-items-center gap-y-4 pt-2 sm:grid-cols-8"
          aria-label="The situations the cast covers"
        >
          {SITUATION_ORDER.map((id, i) => {
            const meta = SITUATIONS[id];
            return (
              <motion.span
                key={id}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={
                  reduced
                    ? { opacity: 1 }
                    : { opacity: 1, y: [0, -4, 0] }
                }
                transition={
                  reduced
                    ? { duration: 0.2 }
                    : { y: { duration: 6, repeat: Infinity, ease: "easeInOut", delay: i * 0.3 }, opacity: { duration: 0.2 } }
                }
                className="flex flex-col items-center gap-1.5"
              >
                <PebbleAvatar seed={`stone-${id}`} situations={[id]} size={40} />
                <Tip label="Situation — what limits a tester, such as a phone screen or a slow connection.">
                  <span className="whitespace-nowrap text-caption text-fg-3">{meta.label}</span>
                </Tip>
              </motion.span>
            );
          })}
        </div>

        <p className="flex items-center gap-2 text-body text-fg-3">
          Try an example:
          <Link
            href="/run/demo"
            className="rounded-chip border border-line bg-raised px-3 py-1.5 text-label text-fg-2 transition-colors duration-[120ms] hover:bg-overlay hover:text-fg"
          >
            chess-lessons demo
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
