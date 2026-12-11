import { Suspense } from "react";
import type { Metadata } from "next";
import { PublicShell } from "@/components/layout/public-shell";
import { TrainScheduleBoard } from "@/components/trains/train-schedule-board";

export const instant = false;

export const metadata: Metadata = {
  title: "All trains",
  description:
    "Browse real Bangladesh railway departures by date, station and train name.",
};

export default function TrainsPage() {
  return (
    <PublicShell>
      <main className="flex-1 bg-slate-950 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-6xl">
          <div className="mb-6 max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Train schedule board
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Every departure shown here comes from the live schedule, route and
              inventory data. Filter by date, station pair or train name.
            </p>
          </div>
          <Suspense
            fallback={
              <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
                Loading train schedules…
              </p>
            }
          >
            <TrainScheduleBoard />
          </Suspense>
        </div>
      </main>
    </PublicShell>
  );
}
