import { AnalyticsIcon } from "@/components/ui/icons";

export function AnalyticsEmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/10 px-4 py-8 text-center">
      <AnalyticsIcon className="h-5 w-5 text-slate-500" />
      <p className="max-w-sm text-sm text-slate-400">{message}</p>
    </div>
  );
}

function SkeletonBlock({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-lg bg-white/10 motion-reduce:animate-none ${className}`} />;
}

/** Initial/loading layout that mirrors the loaded dashboard's rhythm. */
export function AnalyticsSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading analytics report">
      <section className="space-y-3">
        <SkeletonBlock className="h-4 w-28" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 9 }).map((_, index) => (
            <div
              key={index}
              className="rounded-xl border border-white/10 bg-slate-900/60 p-4"
            >
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="mt-3 h-7 w-32" />
              <SkeletonBlock className="mt-3 h-3 w-full" />
              <SkeletonBlock className="mt-1.5 h-3 w-3/4" />
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-white/10 bg-slate-900/60 p-5"
          >
            <SkeletonBlock className="h-4 w-40" />
            <SkeletonBlock className="mt-2 h-3 w-56 max-w-full" />
            <SkeletonBlock className="mt-6 h-44 w-full" />
          </div>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-white/10 bg-slate-900/60 p-5"
          >
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="mt-2 h-3 w-52 max-w-full" />
            <div className="mt-5 space-y-3">
              {Array.from({ length: 5 }).map((__, row) => (
                <SkeletonBlock key={row} className="h-8 w-full" />
              ))}
            </div>
          </div>
        ))}
      </section>

      <div className="rounded-xl border border-white/10 bg-slate-900/60 p-5">
        <SkeletonBlock className="h-4 w-44" />
        <SkeletonBlock className="mt-2 h-3 w-72 max-w-full" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <SkeletonBlock key={index} className="h-24 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
