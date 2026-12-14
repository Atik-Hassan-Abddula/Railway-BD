"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { BookingRecord } from "@/types/booking.types";
import type { PassengerJourneyHistoryRow } from "@/types/analytics.types";
import { PassengerAnalyticsSummary } from "@/components/analytics/passenger-analytics-summary";
import { PassengerFareBreakdown } from "@/components/analytics/passenger-fare-breakdown";
import { AnalyticsEmptyState } from "@/components/analytics/analytics-states";
import {
  PASSENGER_ANALYTICS_PATH,
  bookingDetailsPath,
  buildPassengerAnalyticsPath,
  isPassengerAnalyticsEmpty,
  journeyClassificationTone,
  JOURNEY_CLASSIFICATION_LABELS,
  journeyHistoryNote,
  passengerBookingPath,
  type PassengerAnalyticsData,
} from "@/components/analytics/passenger-analytics-utils";
import {
  bookingStatusTone,
  formatAsOf,
  formatBdt,
  formatCount,
  formatDateKey,
  formatStatusLabel,
  paymentStatusTone,
} from "@/components/analytics/analytics-utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PassengerAnalyticsDashboardProps {
  userName: string;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function JourneyRow({ row }: { row: PassengerJourneyHistoryRow }) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleDetails() {
    if (open) {
      setOpen(false);
      return;
    }

    setOpen(true);
    if (details || loading) return;

    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.get<BookingRecord>(
        bookingDetailsPath(row.bookingId),
      );
      setDetails(result.data);
    } catch (caught) {
      setError(
        errorMessage(
          caught,
          "Could not load fare and station details for this booking.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <article className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-sm font-semibold text-white">
              {row.reference}
            </p>
            <Badge tone={journeyClassificationTone(row.journeyClassification)}>
              {JOURNEY_CLASSIFICATION_LABELS[row.journeyClassification]}
            </Badge>
          </div>
          <p className="text-sm text-slate-200">
            {row.trainName ?? "Train unavailable"}
            {row.routeName ? (
              <span className="text-slate-400"> · {row.routeName}</span>
            ) : null}
          </p>
          <p className="text-xs text-slate-400">
            Journey date{" "}
            <span className="text-slate-300">
              {formatDateKey(row.journeyDateKey)}
            </span>
            {row.createdAt ? (
              <>
                {" "}
                · Booked{" "}
                <span className="text-slate-300">{formatAsOf(row.createdAt)}</span>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge tone={bookingStatusTone(row.bookingStatus)}>
            Booking {formatStatusLabel(row.bookingStatus)}
          </Badge>
          <Badge tone={paymentStatusTone(row.paymentStatus)}>
            Payment {formatStatusLabel(row.paymentStatus)}
          </Badge>
        </div>
      </div>

      <dl className="mt-3 grid gap-3 border-t border-white/10 pt-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-slate-500">
            Traveller-journeys
          </dt>
          <dd className="mt-1 tabular-nums text-slate-200">
            {formatCount(row.travellerJourneys)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-slate-500">
            Booking amount
          </dt>
          <dd className="mt-1 font-medium tabular-nums text-white">
            {formatBdt(row.totalAmount)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-slate-500">
            Booking record
          </dt>
          <dd className="mt-1">
            <Link
              href={passengerBookingPath(row.bookingId)}
              className="text-sm font-medium text-blue-400 hover:text-blue-300"
            >
              View booking details →
            </Link>
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void toggleDetails()}
          aria-expanded={open}
          aria-controls={`fare-${row.bookingId}`}
        >
          {open ? "Hide fare & stations" : "Fare & stations"}
        </Button>
        <p className="text-xs text-slate-400">
          Stations and fare snapshot are loaded from your booking record.
        </p>
      </div>

      {open ? (
        <div id={`fare-${row.bookingId}`} className="mt-3">
          {loading ? (
            <p
              role="status"
              className="rounded-lg border border-white/10 bg-slate-950/40 px-3 py-4 text-sm text-slate-400"
            >
              Loading fare and station details…
            </p>
          ) : null}
          {error ? <Alert variant="error">{error}</Alert> : null}
          {details ? <PassengerFareBreakdown booking={details} /> : null}
        </div>
      ) : null}
    </article>
  );
}

function PassengerAnalyticsSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading your analytics">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-white/10 bg-slate-900/60 p-4"
          >
            <div className="h-3 w-24 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
            <div className="mt-3 h-7 w-32 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
            <div className="mt-3 h-3 w-full animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="h-36 animate-pulse rounded-xl border border-white/10 bg-slate-900/60 motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  );
}

export function PassengerAnalyticsDashboard({
  userName,
}: PassengerAnalyticsDashboardProps) {
  const router = useRouter();
  const [data, setData] = useState<PassengerAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await apiClient.get<PassengerAnalyticsData>(
          buildPassengerAnalyticsPath(),
        );
        if (ignore) return;
        setData(result.data);
      } catch (caught) {
        if (ignore) return;
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push(`/login?next=${encodeURIComponent("/dashboard/analytics")}`);
          return;
        }
        setData(null);
        setError(
          errorMessage(caught, "Could not load your analytics. Please try again."),
        );
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void load();
    return () => {
      ignore = true;
    };
  }, [reloadToken, router]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link href="/dashboard" className="text-xs text-blue-400 hover:text-blue-300">
            ← Dashboard
          </Link>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.18em] text-blue-400">
            My account
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Journey &amp; spend analytics
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Your own booking, payment and refund totals for {userName}. This page
            only shows information from your authenticated account.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-slate-900/60 px-4 py-3 lg:min-w-72">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Report updated
            </p>
            {data ? <Badge tone="slate">Your account</Badge> : null}
          </div>
          {data ? (
            <p className="mt-1 text-sm font-medium text-slate-100">
              <time dateTime={data.asOf}>{formatAsOf(data.asOf)}</time>
            </p>
          ) : (
            <p className="mt-1 text-sm font-medium text-slate-100">
              {loading
                ? "Loading report…"
                : error
                  ? "Report unavailable"
                  : "Waiting for report"}
            </p>
          )}
          <p className="mt-1 text-[11px] text-slate-400">
            Source: {PASSENGER_ANALYTICS_PATH} (session-owned)
          </p>
        </div>
      </header>

      <p className="sr-only" role="status">
        {loading
          ? "Loading passenger analytics"
          : error
            ? "Passenger analytics could not be loaded"
            : data
              ? "Passenger analytics updated"
              : ""}
      </p>

      {error ? (
        <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
          <h2 className="text-base font-semibold text-white">Report unavailable</h2>
          <p className="mt-1 text-sm text-slate-400">{error}</p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => setReloadToken((token) => token + 1)}
          >
            Try again
          </Button>
        </section>
      ) : loading || !data ? (
        <PassengerAnalyticsSkeleton />
      ) : isPassengerAnalyticsEmpty(data) ? (
        <section className="space-y-4">
          <PassengerAnalyticsSummary summary={data.summary} />
          <div className="rounded-xl border border-white/10 bg-slate-900/50 p-2">
            <AnalyticsEmptyState message="No booking, payment or refund activity was found for your account yet. When you book a journey, your history and totals will appear here." />
            <div className="px-4 pb-4 text-center">
              <Link
                href="/trains"
                className="inline-block text-sm font-medium text-blue-400 hover:text-blue-300"
              >
                Browse trains →
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          <PassengerAnalyticsSummary summary={data.summary} />

          <section aria-labelledby="journey-history-heading" className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  id="journey-history-heading"
                  className="text-sm font-semibold uppercase tracking-wider text-slate-400"
                >
                  Journey history
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Your own bookings, with stations and stored fare snapshots
                  available from each booking record.
                </p>
              </div>
              <p className="text-xs text-slate-400">
                {journeyHistoryNote(data.journeyHistory.rows.length, data.journeyHistory.hasMore)}
              </p>
            </div>

            {data.journeyHistory.rows.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-slate-900/50 p-2">
                <AnalyticsEmptyState message="No journey history rows were returned for your account." />
              </div>
            ) : (
              <div className="space-y-3">
                {data.journeyHistory.rows.map((row) => (
                  <JourneyRow key={row.bookingId} row={row} />
                ))}
              </div>
            )}

            {data.journeyHistory.hasMore ? (
              <p className="text-xs text-slate-400">
                Older bookings are not shown in this analytics view. You can still
                open them from{" "}
                <Link href="/dashboard" className="text-blue-400 hover:text-blue-300">
                  your dashboard
                </Link>
                .
              </p>
            ) : null}
          </section>

          <p className="rounded-lg border border-white/10 bg-slate-900/40 px-4 py-3 text-xs leading-5 text-slate-400">
            <span className="font-medium text-slate-200">Privacy note:</span> This
            report is derived only from your authenticated session. It does not accept
            a passenger id, and it does not expose other passengers&apos; bookings,
            payments, refunds, or contact details.
          </p>
        </div>
      )}
    </div>
  );
}
