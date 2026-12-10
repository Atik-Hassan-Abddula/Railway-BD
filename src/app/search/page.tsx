import { Suspense } from "react";
import type { Metadata } from "next";
import { PublicShell } from "@/components/layout/public-shell";
import { SearchResults } from "@/components/search/search-results";

export const metadata: Metadata = { title: "Train search" };

export default function SearchPage() {
  return (
    <PublicShell footer={false}>
      <main className="flex-1 bg-slate-950 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-5xl">
          <Suspense
            fallback={<p className="text-sm text-slate-400">Loading search…</p>}
          >
            <SearchResults />
          </Suspense>
        </div>
      </main>
    </PublicShell>
  );
}
