"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { LoaderCircle, MousePointerClick, RotateCcw } from "lucide-react";
import type { Finding } from "@/contracts/run";
import { fixInitScript } from "@/lib/fix-script";

/**
 * A real, clickable copy of the page the problem was found on, served from our
 * own origin. With "fixed" on, the same script the retest injects is applied on
 * every page load, so the visitor can click through the suggested version.
 * The parent keys it by page and mode, so switching either starts fresh.
 */
/** Desktop width the page is laid out at, matching the testers' desktop viewport. */
const PAGE_WIDTH = 1280;

export function LiveFrame({ path, finding, fixed }: { path: string; finding: Finding; fixed: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const reduced = useReducedMotion();
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [current, setCurrent] = useState(path);
  const script = fixed ? fixInitScript(finding) : "";
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  // Lay the page out at desktop width and shrink it to fit, so it looks like the capture.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setScale(entry.contentRect.width / PAGE_WIDTH);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const onLoad = () => {
    const frame = ref.current;
    setLoading(false);
    if (!frame) return;
    try {
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      if (!doc || !win) return;
      setCurrent(win.location.pathname);
      if (script) {
        const el = doc.createElement("script");
        el.textContent = script;
        (doc.head ?? doc.documentElement).appendChild(el);
      }
    } catch (error) {
      // A page on another origin cannot be fixed in place; it still shows as it is.
      console.error("pebble: could not reach the live page", error);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-panel border border-line bg-raised">
      <div className="flex h-9 items-center gap-2 border-b border-line bg-surface px-3">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        </span>
        <span className="nums min-w-0 flex-1 truncate rounded-chip bg-raised px-3 py-0.5 text-caption text-fg-2">{current}</span>
        <span
          className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption ${
            fixed ? "bg-through/14 text-through" : "bg-overlay text-fg-2"
          }`}
        >
          {fixed ? "With the fix" : "As it is now"}
        </span>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setCurrent(path);
            setReloadKey((k) => k + 1);
          }}
          aria-label="Back to the problem's page"
          className="flex h-6 w-6 items-center justify-center rounded-chip text-fg-3 transition-colors duration-[120ms] hover:bg-overlay hover:text-fg"
        >
          <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      <div ref={boxRef} className="relative aspect-[16/10] w-full overflow-hidden bg-white">
        <iframe
          key={reloadKey}
          ref={ref}
          src={path}
          title={fixed ? "The page with the fix applied" : "The page as it is now"}
          onLoad={onLoad}
          className="absolute left-0 top-0 origin-top-left border-0"
          style={{ width: PAGE_WIDTH, height: PAGE_WIDTH / 1.6, transform: `scale(${scale})`, visibility: scale ? "visible" : "hidden" }}
        />
        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 flex items-center justify-center bg-raised/80"
          >
            <LoaderCircle size={20} className="animate-spin text-fg-2" aria-hidden="true" />
          </motion.div>
        )}
      </div>
      <motion.p
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 border-t border-line bg-surface px-3 py-2 text-caption text-fg-2"
      >
        <MousePointerClick size={14} strokeWidth={1.75} aria-hidden="true" />
        This is the real page. Click around it the way a tester would.
      </motion.p>
    </div>
  );
}
