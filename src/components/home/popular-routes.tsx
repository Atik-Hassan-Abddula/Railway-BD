"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import type { PublicTrainSchedule } from "@/types/public-search.types";
import {
  buildTrainBoardPath,
  defaultJourneyDate,
} from "@/components/trains/train-board-utils";
import { buildTrainSearchPagePath } from "@/components/search/search-utils";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RouteIcon } from "@/components/ui/icons";
import { Alert } from "@/components/ui/alert";

interface PopularRoute {
  key: string;
  from: { id: string; name: string; code: string };
  to: { id: string; name: string; code: string };
  trainCount: number;
  nextDeparture: string;
  journeyDate: string;
  minimumFare: number | null;
  currency: string;
}

/** Groups real public departures into unique origin-destination cards. */
export function toPopularRoutes(
  items: PublicTrainSchedule[],
  limit = 6,
): PopularRoute[] {
  const byPair = new Map<string, PopularRoute>();

  for (const item of items) {
    const from = item.origin.station;
    const to = item.destination.station;
    if (!from._id || !to._id || from._id === to._id) continue;

    const key = `${from._id}:${to._id}`;
    const existing = byPair.get(key);

    if (!existing) {
      byPair.set(key, {
        key,
        from: { id: from._id, name: from.name, code: from.code },
        to: { id: to._id, name: to.name, code: to.code },
        trainCount: 1,
        nextDeparture: item.departureAt,
        journeyDate: item.journeyDate,
        minimumFare: item.fare?.perPassenger ?? null,
        currency: item.fare?.currency ?? "BDT",
      });
      continue;
    }

    existing.trainCount += 1;
    if (item.departureAt < existing.nextDeparture) {
      existing.nextDeparture = item.departureAt;
      existing.journeyDate = item.journeyDate;
    }
    if (
      item.fare &&
      (existing.minimumFare === null || item.fare.perPassenger < existing.minimumFare)
    ) {
      existing.minimumFare = item.fare.perPassenger;
      existing.currency = item.fare.currency;
    }
  }

  return [...byPair.values()]
    .sort(
      (a, b) =>
        b.trainCount - a.trainCount ||
        a.nextDeparture.localeCompare(b.nextDeparture),
    )
    .slice(0, limit);
}

function RouteCard({ route }: { route: PopularRoute }) {
  return (
    <Link
      href={buildTrainSearchPagePath({
        fromStationId: route.from.id,
        toStationId: route.to.id,
        date: route.journeyDate,
      })}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-blue-400/30 hover:bg-slate-900/90 hover:shadow-2xl hover:shadow-blue-950/30"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/60 to-transparent opacity-0 transition-opacity group-hover:opacity-100"
      />
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-300 ring-1 ring-inset ring-blue-500/20">
          <RouteIcon className="h-5 w-5" />
        </span>
        <Badge tone="blue">
          {route.trainCount} train{route.trainCount === 1 ? "" : "s"}
        </Badge>
      </div>

      <div className="mt-4 flex items-center gap-2 text-base font-semibold text-white">
        <span>{route.from.code}</span>
        <span aria-hidden="true" className="text-slate-500">
          →
        </span>
        <span>{route.to.code}</span>
      </div>
      <p className="mt-1 truncate text-xs text-slate-400">
        {route.from.name} → {route.to.name}
      </p>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-500">
        <span className="truncate">
          Next {formatScheduleDateTime(route.nextDeparture)}
        </span>
        <span className="shrink-0 font-medium text-slate-400">
          {route.minimumFare !== null
            ? `From ${route.currency} ${route.minimumFare}`
            : "Fare in app"}
        </span>
      </div>
    </Link>
  );
}

export function PopularRoutes() {
  const [routes, setRoutes] = useState<PopularRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const result = await apiClient.get<PublicTrainSchedule[]>(
          buildTrainBoardPath({
            date: defaultJourneyDate(),
            upcoming: true,
            page: 1,
            limit: 20,
          }),
        );
        if (ignore) return;

        setRoutes(toPopularRoutes(result.data));
        setError(null);
      } catch {
        if (ignore) return;
        setError("Popular routes are unavailable right now.");
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void load();
    return () => {
      ignore = true;
    };
  }, [reloadToken]);

  return (
    <div>
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="h-44 animate-pulse rounded-2xl border border-white/10 bg-slate-900/60"
            />
          ))}
        </div>
      ) : null}

      {!loading && error ? (
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
          <Alert variant="error">{error}</Alert>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() => {
              setLoading(true);
              setReloadToken((token) => token + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}

      {!loading && !error && routes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center">
          <h3 className="text-sm font-semibold text-white">
            Route highlights will appear here
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Public schedules are not available right now. Browse the train board for
            the latest departures.
          </p>
          <Link
            href="/trains"
            className="mt-4 inline-flex h-9 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
          >
            Browse trains
          </Link>
        </div>
      ) : null}

      {!loading && !error && routes.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {routes.map((route) => (
            <RouteCard key={route.key} route={route} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
