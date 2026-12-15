"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { RailwayLoader } from "@/components/ui/railway-loader";

const emptySubscribe = () => () => {};
const MIN_SPLASH_MS = 600;
const FADE_OUT_MS = 180;

/**
 * Branded splash shown on the initial document paint (including reload).
 * It renders on the server (and during hydration) so it is visible immediately,
 * then fades out once the app is ready and the minimum visible duration has
 * elapsed. If the app becomes ready after the minimum, it hides immediately.
 */
export function InitialSplash() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [minElapsed, setMinElapsed] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const start =
      (window as Window & { __rwSplashStart?: number }).__rwSplashStart ?? Date.now();
    const remaining = Math.max(0, MIN_SPLASH_MS - (Date.now() - start));
    const id = window.setTimeout(() => setMinElapsed(true), remaining);
    return () => window.clearTimeout(id);
  }, []);

  const hiding = mounted && minElapsed;

  useEffect(() => {
    if (!hiding) return;
    const id = window.setTimeout(() => setGone(true), FADE_OUT_MS);
    return () => window.clearTimeout(id);
  }, [hiding]);

  if (gone) return null;

  return (
    <div
      id="rw-initial-splash"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-slate-950 transition-opacity duration-200 ease-out motion-reduce:transition-none ${hiding ? "pointer-events-none opacity-0" : "opacity-100"}`}
    >
      {/* ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/10 blur-3xl" />
        <div className="absolute left-1/2 top-[58%] h-40 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>
      <div className={`relative transition-transform duration-200 ease-out motion-reduce:transition-none ${hiding ? "scale-[0.985]" : "scale-100"}`}>
        <RailwayLoader label="Preparing your journey..." />
      </div>
    </div>
  );
}
