"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { ApiMeta } from "@/types/api.types";
import type { PublicTrainSchedule } from "@/types/public-search.types";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { formatDuration } from "@/utils/date-time";
import {
  AVAILABILITY_LABELS,
  availabilityDetail,
  availabilityTone,
  formatFare,
} from "@/components/search/search-utils";
import { usePublicStations } from "@/components/stations/use-public-stations";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SwapIcon, TrainIcon } from "@/components/ui/icons";
import {
  buildBookingPagePath,
  buildTrainBoardPath,
  buildTrainDetailsPagePath,
  defaultJourneyDate,
} from "@/components/trains/train-board-utils";

const PAGE_SIZE = 12;
const COMPACT_LIMIT = 6;
const FALLBACK_LIMIT = 6;

interface AppliedFilters {
  date: string;
  fromStationId: string;
  toStationId: string;
  search: string;
  page: number;
}

interface TrainScheduleCardProps {
  item: PublicTrainSchedule;
  fromStationId?: string;
  toStationId?: string;
}

function TrainScheduleCard({
  item,
  fromStationId,
  toStationId,
}: TrainScheduleCardProps) {
  return (
    <article className="group rounded-xl border border-white/10 bg-slate-900/60 p-4 transition-colors hover:border-blue-400/20 sm:p-5">
      <div className="flex gap-4">
        {/* No train-specific photograph exists in the data model, so a
            styled railway placeholder is shown instead of a fake image. */}
        <div
          aria-hidden="true"
          className="hidden h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/15 via-slate-900/40 to-slate-800/30 text-blue-300 ring-1 ring-inset ring-blue-500/20 sm:flex"
        >
          <TrainIcon className="h-8 w-8" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">
                {item.train.name}{" "}
                <span className="font-mono text-xs font-normal text-blue-300">
                  {item.train.code}
                </span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {item.route.name} · {item.journeyDate} · {item.stopsCount} stops ·{" "}
                {item.durationMinutes !== null
                  ? formatDuration(item.durationMinutes)
                  : "Duration unavailable"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {item.scheduleStatus !== "SCHEDULED" ? (
                <Badge tone="amber">{item.scheduleStatus}</Badge>
              ) : null}
              <Badge tone={availabilityTone(item.availability.status)}>
                {AVAILABILITY_LABELS[item.availability.status]}
              </Badge>
            </div>
          </div>

          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                Departure
              </p>
              <p className="font-medium text-white">{item.origin.station.name}</p>
              <p className="text-xs text-slate-400">
                {item.origin.departureAt
                  ? formatScheduleDateTime(item.origin.departureAt)
                  : "Time not published"}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                Arrival
              </p>
              <p className="font-medium text-white">{item.destination.station.name}</p>
              <p className="text-xs text-slate-400">
                {item.destination.arrivalAt
                  ? formatScheduleDateTime(item.destination.arrivalAt)
                  : "Time not published"}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-sm font-medium text-white">
                {formatFare(item.fare)}
              </span>
              <span className="text-xs text-slate-500">
                {item.availability.availableSeats !== null
                  ? `${item.availability.availableSeats} seat${
                      item.availability.availableSeats === 1 ? "" : "s"
                    } available`
                  : availabilityDetail(item.availability)}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={buildTrainDetailsPagePath(item.scheduleId, {
                  journeyDate: item.journeyDate,
                  fromStationId,
                  toStationId,
                })}
                className="inline-flex h-8 items-center rounded-lg border border-white/10 px-3 text-xs font-medium text-slate-200 hover:bg-white/5"
              >
                Details
              </Link>
              <Link
                href={buildBookingPagePath(item.scheduleId, {
                  journeyDate: item.journeyDate,
                  fromStationId,
                  toStationId,
                })}
                className="inline-flex h-8 items-center rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Book ticket
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export interface TrainScheduleBoardProps {
  /** Homepage variant: fewer rows, no pagination. */
  compact?: boolean;
}

export function TrainScheduleBoard({ compact = false }: TrainScheduleBoardProps) {
  // The homepage keeps the hero search as its only train-search form; the
  // compact board only lists departures, so it does not load station filters.
  const {
    stations,
    loading: stationsLoading,
    error: stationsError,
  } = usePublicStations(!compact);

  const [date, setDate] = useState(defaultJourneyDate);
  const [fromStationId, setFromStationId] = useState("");
  const [toStationId, setToStationId] = useState("");
  const [search, setSearch] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [applied, setApplied] = useState<AppliedFilters>({
    date: defaultJourneyDate(),
    fromStationId: "",
    toStationId: "",
    search: "",
    page: 1,
  });

  const [items, setItems] = useState<PublicTrainSchedule[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [fallbackItems, setFallbackItems] = useState<PublicTrainSchedule[]>([]);
  const [fallbackLoading, setFallbackLoading] = useState(false);
  const [fallbackError, setFallbackError] = useState<string | null>(null);

  // A filter is active when anything differs from the initial board state.
  // The date counts only when the passenger changed it.
  const filtersApplied = Boolean(
    applied.fromStationId ||
      applied.toStationId ||
      applied.search ||
      applied.date !== defaultJourneyDate(),
  );
  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const result = await apiClient.get<PublicTrainSchedule[]>(
          buildTrainBoardPath({
            ...applied,
            limit: compact ? COMPACT_LIMIT : PAGE_SIZE,
          }),
        );
        if (ignore) return;

        setItems(result.data);
        setMeta(result.meta);
        setError(null);

        if (result.data.length > 0) {
          setFallbackItems([]);
          setFallbackError(null);
          setFallbackLoading(false);
          return;
        }

        // Nothing matched (or the day is empty): fetch the next available
        // departures starting at the selected date, across later dates and
        // without the station or train-name filters. It can never repeat the
        // failed single-day query.
        setFallbackLoading(true);
        try {
          const fallback = await apiClient.get<PublicTrainSchedule[]>(
            buildTrainBoardPath({
              date: applied.date,
              upcoming: true,
              page: 1,
              limit: FALLBACK_LIMIT,
            }),
          );
          if (ignore) return;
          const alreadyShown = new Set(
            result.data.map((item) => item.scheduleId),
          );
          setFallbackItems(
            fallback.data.filter((item) => !alreadyShown.has(item.scheduleId)),
          );
          setFallbackError(null);
        } catch (caught) {
          if (ignore) return;
          setFallbackItems([]);
          setFallbackError(
            caught instanceof Error
              ? caught.message
              : "Could not load other available trains.",
          );
        } finally {
          if (!ignore) setFallbackLoading(false);
        }
      } catch (caught) {
        if (ignore) return;
        setError(
          caught instanceof ApiClientError
            ? caught.message
            : caught instanceof Error
              ? caught.message
              : "Could not load train schedules.",
        );
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void load();

    return () => {
      ignore = true;
    };
  }, [applied, compact, filtersApplied, reloadToken]);

  const stationOptions = stations.map((station) => ({
    value: station._id,
    label: `${station.name} (${station.code})`,
  }));
  const toOptions = stationOptions.filter((option) => option.value !== fromStationId);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if ((fromStationId && !toStationId) || (!fromStationId && toStationId)) {
      setFormError("Select both stations or neither.");
      return;
    }
    if (fromStationId && fromStationId === toStationId) {
      setFormError("Origin and destination must differ.");
      return;
    }
    setLoading(true);
    setApplied({ date, fromStationId, toStationId, search: search.trim(), page: 1 });
  }

  function goToPage(page: number) {
    setLoading(true);
    setApplied((current) => ({ ...current, page }));
  }

  return (
    <div className="space-y-5">
      {compact ? null : (
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5"
        noValidate
      >
        {formError ? <Alert variant="error">{formError}</Alert> : null}
        {stationsError ? <Alert variant="error">{stationsError}</Alert> : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            label="Journey date"
            name="date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
          <Select
            label="From station"
            name="fromStationId"
            value={fromStationId}
            onChange={(event) => {
              setFromStationId(event.target.value);
              if (event.target.value === toStationId) setToStationId("");
            }}
            options={stationOptions}
            placeholder={stationsLoading ? "Loading stations…" : "Any origin"}
            disabled={stationsLoading || Boolean(stationsError)}
          />
          <Select
            label="To station"
            name="toStationId"
            value={toStationId}
            onChange={(event) => setToStationId(event.target.value)}
            options={toOptions}
            placeholder={!fromStationId ? "Any destination" : "Select destination"}
            disabled={stationsLoading || Boolean(stationsError)}
          />
          <Input
            label="Train name"
            name="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="e.g. Suborno"
          />
          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1" disabled={stationsLoading}>
              Search
            </Button>
            <Button
              type="button"
              variant="ghost"
              aria-label="Swap stations"
              onClick={() => {
                setFromStationId(toStationId);
                setToStationId(fromStationId);
              }}
              disabled={!fromStationId && !toStationId}
            >
              <SwapIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </form>
      )}

      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">
            {compact ? "Upcoming departures" : "Train schedule board"}
          </h2>
          <p className="text-sm text-slate-400">
            {applied.date} · Asia/Dhaka · real schedules only
          </p>
        </div>
      </div>

      {loading ? (
        <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
          Loading schedules…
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

      {!loading && !error && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center">
          <h3 className="text-sm font-semibold text-white">
            {filtersApplied
              ? "No departures matched your filters"
              : "No upcoming trains are currently available"}
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            {filtersApplied
              ? "Try another date, station pair or train name. Other available trains are listed below."
              : "Check back later or choose another journey date."}
          </p>
        </div>
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <section
          aria-labelledby="other-available-trains"
          className="mt-8 border-t border-blue-500/20 pt-6"
        >
          <div className="mb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-300">
              Next available
            </p>
            <h3
              id="other-available-trains"
              className="mt-1 text-lg font-semibold text-white"
            >
              Other Available Trains
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              No departures were found on {applied.date}. These are the next
              upcoming trains, without your station or train-name filters.
            </p>
          </div>

          {fallbackLoading ? (
            <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              Loading other available trains…
            </p>
          ) : null}

          {fallbackError ? (
            <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/60 p-4">
              <Alert variant="error">{fallbackError}</Alert>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFallbackLoading(true);
                  setReloadToken((token) => token + 1);
                }}
              >
                Try again
              </Button>
            </div>
          ) : null}

          {!fallbackLoading && !fallbackError && fallbackItems.length > 0 ? (
            <div className={compact ? "grid gap-3 md:grid-cols-2" : "space-y-3"}>
              {fallbackItems.map((item) => (
                <TrainScheduleCard key={item.scheduleId} item={item} />
              ))}
            </div>
          ) : null}

          {!fallbackLoading && !fallbackError && fallbackItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center">
              <h4 className="text-sm font-semibold text-white">
                No other upcoming trains are currently available
              </h4>
              <p className="mt-1 text-sm text-slate-400">
                New departures will appear here when schedules are published.
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {items.length > 0 ? (
        <div className={compact ? "grid gap-3 md:grid-cols-2" : "space-y-3"}>
          {items.map((item) => (
            <TrainScheduleCard
              key={item.scheduleId}
              item={item}
              fromStationId={applied.fromStationId || undefined}
              toStationId={applied.toStationId || undefined}
            />
          ))}
        </div>
      ) : null}

      {!compact && meta && meta.totalPages > 1 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Page {meta.page} of {meta.totalPages} · {meta.total} departure
            {meta.total === 1 ? "" : "s"}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={loading || applied.page <= 1}
              onClick={() => goToPage(applied.page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={loading || applied.page >= meta.totalPages}
              onClick={() => goToPage(applied.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
