"use client";

import { useSyncExternalStore } from "react";
import { RailwayLoader } from "@/components/ui/railway-loader";

const emptySubscribe = () => () => {};

/**
 * Branded splash shown on the initial document paint (including reload).
 * It renders on the server (and during hydration) so it is visible immediately,
 * then removes itself once the client snapshot is used. No timers: readiness is
 * the post-hydration render itself.
 */
export function InitialSplash() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  if (mounted) return null;

  return (
    <div
      id="rw-initial-splash"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950"
    >
      {/* ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/10 blur-3xl" />
        <div className="absolute left-1/2 top-[58%] h-40 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>
      <div className="relative">
        <RailwayLoader label="Preparing your journey..." />
      </div>
    </div>
  );
}
