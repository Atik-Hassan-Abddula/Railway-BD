"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import type { ApiMeta } from "@/types/api.types";
import type { PublicScheduleResult } from "@/types/public-search.types";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { formatDuration } from "@/utils/date-time";
import {
  AVAILABILITY_LABELS,
  availabilityDetail,
  availabilityTone,
  buildPublicScheduleSearchPath,
  buildTrainSearchPagePath,
  formatFare,
  parsePublicSearchQuery,
} from "@/components/search/search-utils";
import { buildBookingPagePath } from "@/components/trains/train-board-utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const PAGE_SIZE = 20;

export function SearchResults() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const parsed = parsePublicSearchQuery(searchParams);
  const valid = parsed !== null;
  const fromStationId = parsed?.fromStationId ?? "";
  const toStationId = parsed?.toStationId ?? "";
  const date = parsed?.date ?? "";
  const page = parsed?.page ?? 1;

  const [results, setResults] = useState<PublicScheduleResult[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [loading, setLoading] = useState(valid);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!valid) return;
    let ignore = false;

    apiClient
      .get<PublicScheduleResult[]>(
        buildPublicScheduleSearchPath({
          fromStationId,
          toStationId,
          date,
          page,
          limit: PAGE_SIZE,
        }),
      )
      .then((result) => {
        if (ignore) return;
        setResults(result.data);
        setMeta(result.meta);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (ignore) return;
        setError(caught instanceof Error ? caught.message : "Could not search trains.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [valid, fromStationId, toStationId, date, page, reloadToken]);

  function goToPage(nextPage: number) {
    setLoading(true);
    router.push(
      buildTrainSearchPagePath({
        fromStationId,
        toStationId,
        date,
        page: nextPage,
      }),
    );
  }

  if (!parsed) {
    return (
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-6">
        <h1 className="text-lg font-semibold text-white">Invalid search</h1>
        <p className="mt-1 text-sm text-slate-400">
          Choose two different stations and a valid journey date.
        </p>
        <Link
          href="/#search"
          className="mt-4 inline-block text-sm font-medium text-blue-400 hover:text-blue-300"
        >
          ← Start a new search
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Train search</h1>
          <p className="mt-1 text-sm text-slate-400">
            Departures on {parsed.date} · Asia/Dhaka
          </p>
        </div>
        <Link
          href="/#search"
          className="text-sm font-medium text-blue-400 hover:text-blue-300"
        >
          Modify search
        </Link>
      </div>

      <Alert variant="info">
        Availability is a whole-journey seat pool, not per boarding segment. Fares
        are per passenger and may vary by seat class.
      </Alert>

      {loading ? (
        <p className="rounded-xl border border-white/10 bg-slate-900/60 p-10 text-center text-sm text-slate-400">
          Searching trains…
        </p>
      ) : null}

      {error ? (
        <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <Alert variant="error">{error}</Alert>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setReloadToken((token) => token + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}

      {!loading && !error && results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-slate-900/40 p-10 text-center">
          <h2 className="text-base font-semibold text-white">No trains found</h2>
          <p className="mt-1 text-sm text-slate-400">
            There are no matching departures for this journey date. Try another date
            or station pair.
          </p>
          <Link
            href="/#search"
            className="mt-4 inline-block text-sm font-medium text-blue-400 hover:text-blue-300"
          >
            Change your search
          </Link>
        </div>
      ) : null}

      {results.length > 0 ? (
        <div className="space-y-3">
          {results.map((result) => (
            <article
              key={result.scheduleId}
              className="rounded-xl border border-white/10 bg-slate-900/60 p-4 sm:p-5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {result.train.name}{" "}
                    <span className="font-mono text-xs font-normal text-blue-300">
                      {result.train.code}
                    </span>
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {result.route.name} · {result.journeyDate}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.scheduleStatus !== "SCHEDULED" ? (
                    <Badge tone="amber">{result.scheduleStatus}</Badge>
                  ) : null}
                  <Badge tone={availabilityTone(result.availability.status)}>
                    {AVAILABILITY_LABELS[result.availability.status]}
                  </Badge>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">
                    Departure
                  </p>
                  <p className="text-lg font-semibold text-white">
                    {result.from.station.name}
                  </p>
                  <p className="text-sm text-slate-400">
                    {result.from.departureAt
                      ? formatScheduleDateTime(result.from.departureAt)
                      : "Time not published"}
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 sm:flex-col">
                  <span className="h-px flex-1 bg-white/10 sm:h-8 sm:w-px" aria-hidden="true" />
                  {result.durationMinutes !== null
                    ? formatDuration(result.durationMinutes)
                    : "Duration unavailable"}
                  <span className="h-px flex-1 bg-white/10 sm:h-8 sm:w-px" aria-hidden="true" />
                </div>

                <div className="sm:text-right">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">
                    Arrival
                  </p>
                  <p className="text-lg font-semibold text-white">
                    {result.to.station.name}
                  </p>
                  <p className="text-sm text-slate-400">
                    {result.to.arrivalAt
                      ? formatScheduleDateTime(result.to.arrivalAt)
                      : "Time not published"}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-1.5 border-t border-white/10 pt-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-medium text-white">{formatFare(result.fare)}</span>
                  <span className="text-xs text-slate-500">
                    {availabilityDetail(result.availability)}
                  </span>
                </div>
                <Link
                  href={buildBookingPagePath(result.scheduleId, {
                    journeyDate: result.journeyDate,
                    fromStationId: result.from.station._id,
                    toStationId: result.to.station._id,
                  })}
                  className="inline-flex h-8 items-center rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Book ticket
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {meta && meta.totalPages > 1 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Page {meta.page} of {meta.totalPages} · {meta.total} result
            {meta.total === 1 ? "" : "s"}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={loading || page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={loading || page >= meta.totalPages}
              onClick={() => goToPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
