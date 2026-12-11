import { Suspense } from "react";
import type { Metadata } from "next";
import { PublicShell } from "@/components/layout/public-shell";
import { TrainScheduleDetailsView } from "@/components/trains/train-schedule-details";
import { objectIdSchema } from "@/validations/common.schema";

// Dynamic departure id: rendered per request.
export const instant = false;

export const metadata: Metadata = { title: "Train details" };

export default async function TrainDetailsPage({
  params,
}: {
  params: Promise<{ scheduleId: string }>;
}) {
  const { scheduleId } = await params;
  // The API re-validates; this only avoids rendering an obviously invalid id.
  const valid = objectIdSchema.safeParse(scheduleId).success;

  return (
    <PublicShell>
      <main className="flex-1 bg-slate-950 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-5xl">
          {valid ? (
            <Suspense
              fallback={
                <p className="text-sm text-slate-400">Loading train details…</p>
              }
            >
              <TrainScheduleDetailsView scheduleId={scheduleId} />
            </Suspense>
          ) : (
            <p className="text-sm text-slate-400">This train id is not valid.</p>
          )}
        </div>
      </main>
    </PublicShell>
  );
}
