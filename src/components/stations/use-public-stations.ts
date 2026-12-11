"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import type { PublicStationSummary } from "@/types/public-search.types";
import { buildPublicStationListPath } from "@/components/search/search-utils";

/** Loads the anonymous station catalogue once, across all pages. */
export function usePublicStations(enabled = true) {
  const [stations, setStations] = useState<PublicStationSummary[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let ignore = false;

    async function load() {
      try {
        const first = await apiClient.get<PublicStationSummary[]>(
          buildPublicStationListPath({ page: 1, limit: 100 }),
        );
        const totalPages = first.meta?.totalPages ?? 1;
        let all = first.data;

        if (totalPages > 1) {
          const rest = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, index) =>
              apiClient.get<PublicStationSummary[]>(
                buildPublicStationListPath({ page: index + 2, limit: 100 }),
              ),
            ),
          );
          all = [...all, ...rest.flatMap((result) => result.data)];
        }

        if (!ignore) {
          setStations(all);
          setError(null);
        }
      } catch (caught) {
        if (!ignore) {
          setError(
            caught instanceof Error ? caught.message : "Could not load stations.",
          );
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void load();
    return () => {
      ignore = true;
    };
  }, [enabled]);

  return { stations, loading, error };
}
