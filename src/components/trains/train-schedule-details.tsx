"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import type { PublicTrainScheduleDetails } from "@/types/public-search.types";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { formatDuration } from "@/utils/date-time";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SeatMap } from "@/components/booking/seat-map";
import {
  buildBookingPagePath,
  buildTrainDetailsPath,
} from "@/components/trains/train-board-utils";

export interface TrainScheduleDetailsViewProps {
  scheduleId: string;
}

export function TrainScheduleDetailsView({ scheduleId }: TrainScheduleDetailsViewProps) {
  const searchParams = useSearchParams();
  const journeyDate = searchParams.get("journeyDate") ?? undefined;
  const fromStationId = searchParams.get("fromStationId") ?? undefined;
  const toStationId = searchParams.get("toStationId") ?? undefined;

  const [details, setDetails] = useState<PublicTrainScheduleDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<PublicTrainScheduleDetails>(
        buildTrainDetailsPath(scheduleId, {
          journeyDate,
          fromStationId,
          toStationId,
        }),
      )
      .then((result) => {
        if (ignore) return;
        setDetails(result.data);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (ignore) return;
        setError(caught instanceof Error ? caught.message : "Could not load this train.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [scheduleId, journeyDate, fromStationId, toStationId, reloadToken]);

  if (loading) {
    return (
      <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
        Loading train details…
      </p>
    );
  }

  if (error || !details) {
    return (
      <div className="space-y-3">
        <Alert variant="error">{error ?? "This train could not be found."}</Alert>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setReloadToken((t) => t + 1);
            }}
          >
            Try again
          </Button>
          <Link
            href="/trains"
            className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-slate-300 hover:bg-white/5"
          >
            ← All trains
          </Link>
        </div>
      </div>
    );
  }

  const durationMinutes =
    new Date(details.to.arrivalAt ?? details.arrivalAt).getTime() >
    new Date(details.from.departureAt ?? details.departureAt).getTime()
      ? Math.round(
          (new Date(details.to.arrivalAt ?? details.arrivalAt).getTime() -
            new Date(details.from.departureAt ?? details.departureAt).getTime()) /
            60_000,
        )
      : null;
  const bookable = details.inventory && details.inventory.availableSeats > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/trains" className="text-xs text-blue-400 hover:text-blue-300">
            ← All trains
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            {details.train.name}{" "}
            <span className="font-mono text-sm font-normal text-blue-300">
              {details.train.code}
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {details.route.name} · {details.journeyDate} · Asia/Dhaka
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="blue">{details.scheduleStatus}</Badge>
          {details.inventory ? (
            <Badge tone={details.inventory.availableSeats > 0 ? "green" : "amber"}>
              {details.inventory.availableSeats} of {details.inventory.totalSeats} seats
            </Badge>
          ) : (
            <Badge tone="slate">Inventory not open</Badge>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Boarding</p>
          <p className="mt-1 font-semibold text-white">{details.from.station.name}</p>
          <p className="text-xs text-slate-400">
            {formatScheduleDateTime(details.from.departureAt)}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Destination</p>
          <p className="mt-1 font-semibold text-white">{details.to.station.name}</p>
          <p className="text-xs text-slate-400">
            {formatScheduleDateTime(details.to.arrivalAt)}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Journey</p>
          <p className="mt-1 font-semibold text-white">
            {durationMinutes !== null ? formatDuration(durationMinutes) : "Duration unavailable"}
          </p>
          <p className="text-xs text-slate-400">{details.distanceKm} km · {details.route.stops.length} stops</p>
        </div>
      </div>

      <section className="rounded-2xl border border-white/10 bg-slate-900/40 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-white">Seat map</h2>
        <p className="mt-1 text-xs text-slate-400">
          Whole-journey seat occupancy. Booked and held seats cannot be selected.
        </p>
        <div className="mt-4">
          <SeatMap coaches={details.coaches} readOnly maxSeats={6} />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
            {details.coaches.map((coach) => (
              <span key={coach._id}>
                {coach.code} · {coach.coachType.replaceAll("_", " ")}:{" "}
                <strong className="text-slate-200">
                  {typeof coach.farePerSeat === "number"
                    ? `BDT ${coach.farePerSeat}`
                    : "fare unavailable"}
                </strong>
              </span>
            ))}
          </div>
          {bookable ? (
            <Link
              href={buildBookingPagePath(details.scheduleId, {
                journeyDate: details.journeyDate,
                fromStationId: details.from.station._id,
                toStationId: details.to.station._id,
              })}
              className="inline-flex h-10 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Book ticket
            </Link>
          ) : (
            <span className="text-xs text-amber-300">
              Booking is unavailable for this departure.
            </span>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-slate-900/40 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-white">Route stops</h2>
        <ol className="mt-3 divide-y divide-white/5">
          {details.route.stops.map((stop) => (
            <li key={`${stop.sequence}-${stop.station._id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-slate-200">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-[11px] text-slate-400">
                  {stop.sequence}
                </span>
                {stop.station.name}{" "}
                <span className="text-xs text-slate-500">({stop.station.code})</span>
              </span>
              <span className="text-xs text-slate-400">
                Arr {formatScheduleDateTime(stop.arrivalAt)} · Dep{" "}
                {formatScheduleDateTime(stop.departureAt)}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
