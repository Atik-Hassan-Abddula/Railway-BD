"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnalyticsFiltersForm } from "@/components/analytics/analytics-filters";
import { AnalyticsSummary } from "@/components/analytics/analytics-summary";
import {
  BreakdownPanel,
  StatusBreakdownPanel,
} from "@/components/analytics/analytics-breakdowns";
import { AnalyticsReconciliation } from "@/components/analytics/analytics-reconciliation";
import { AnalyticsSkeleton } from "@/components/analytics/analytics-states";
import { TrendChart } from "@/components/analytics/analytics-trend-chart";
import {
  EMPTY_ANALYTICS_FILTERS,
  analyticsScopeLabel,
  buildAdminAnalyticsPath,
  filtersEqual,
  formatAsOf,
  formatBdt,
  formatCount,
  formatDateKey,
  hasAnalyticsFilterErrors,
  hasAnalyticsFilters,
  isAnalyticsSnapshotEmpty,
  normalizeAnalyticsFilters,
  validateAnalyticsFilters,
  type AdminAnalyticsData,
  type AnalyticsFilterErrors,
  type AnalyticsFilters,
} from "@/components/analytics/analytics-utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { RouteRecord } from "@/types/route.types";
import type { TrainRecord } from "@/types/train.types";

interface ReferenceData {
  trains: TrainRecord[];
  routes: RouteRecord[];
}

function referencePath(base: string, page: number): string {
  return `${base}?page=${page}&limit=100`;
}

async function loadAllPages<T>(pathFor: (page: number) => string): Promise<T[]> {
  const first = await apiClient.get<T[]>(pathFor(1));
  const totalPages = first.meta?.totalPages ?? 1;
  if (totalPages <= 1) return first.data;

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      apiClient.get<T[]>(pathFor(index + 2)),
    ),
  );

  return [...first.data, ...rest.flatMap((result) => result.data)];
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function AnalyticsDashboard() {
  const router = useRouter();

  const [draftFilters, setDraftFilters] =
    useState<AnalyticsFilters>(EMPTY_ANALYTICS_FILTERS);
  const [appliedFilters, setAppliedFilters] =
    useState<AnalyticsFilters>(EMPTY_ANALYTICS_FILTERS);
  const [filterErrors, setFilterErrors] = useState<AnalyticsFilterErrors>({});
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const [references, setReferences] = useState<ReferenceData>({
    trains: [],
    routes: [],
  });
  const [referencesLoading, setReferencesLoading] = useState(true);
  const [referencesError, setReferencesError] = useState<string | null>(null);
  const [referencesToken, setReferencesToken] = useState(0);

  useEffect(() => {
    let ignore = false;

    async function loadReport() {
      setLoading(true);
      setError(null);
      setForbidden(false);

      try {
        const result = await apiClient.get<AdminAnalyticsData>(
          buildAdminAnalyticsPath(appliedFilters),
        );
        if (ignore) return;
        setData(result.data);
      } catch (caught) {
        if (ignore) return;

        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push("/login");
          return;
        }
        if (caught instanceof ApiClientError && caught.status === 403) {
          setData(null);
          setForbidden(true);
          return;
        }

        setData(null);
        setError(
          errorMessage(caught, "Could not load the analytics report. Please try again."),
        );
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void loadReport();

    return () => {
      ignore = true;
    };
  }, [appliedFilters, reloadToken, router]);

  useEffect(() => {
    let ignore = false;

    async function loadReferences() {
      setReferencesLoading(true);
      setReferencesError(null);

      try {
        const [trains, routes] = await Promise.all([
          loadAllPages<TrainRecord>((page) =>
            referencePath("/api/v1/trains", page),
          ),
          loadAllPages<RouteRecord>((page) =>
            referencePath("/api/v1/routes", page),
          ),
        ]);
        if (ignore) return;
        setReferences({ trains, routes });
      } catch (caught) {
        if (ignore) return;
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push("/login");
          return;
        }
        setReferencesError(
          errorMessage(caught, "Could not load train and route filter options."),
        );
      } finally {
        if (!ignore) setReferencesLoading(false);
      }
    }

    void loadReferences();

    return () => {
      ignore = true;
    };
  }, [referencesToken, router]);

  const trainOptions = references.trains.map((train) => ({
    value: train._id,
    label: train.code ? `${train.name} (${train.code})` : train.name,
  }));
  const routeOptions = references.routes.map((route) => ({
    value: route._id,
    label: route.name,
  }));
  const selectedTrain = references.trains.find(
    (train) => train._id === appliedFilters.trainId,
  );
  const selectedRoute = references.routes.find(
    (route) => route._id === appliedFilters.routeId,
  );
  const appliedScope = analyticsScopeLabel(
    appliedFilters,
    selectedTrain?.name,
    selectedRoute?.name,
  );

  function handleFilterChange(field: keyof AnalyticsFilters, value: string) {
    setDraftFilters((current) => ({ ...current, [field]: value }));
    setFilterErrors({});
  }

  function handleApply() {
    const next = normalizeAnalyticsFilters(draftFilters);
    const errors = validateAnalyticsFilters(next);

    setDraftFilters(next);
    setFilterErrors(errors);
    if (hasAnalyticsFilterErrors(errors)) return;

    if (filtersEqual(next, appliedFilters)) {
      if (error) setReloadToken((token) => token + 1);
      return;
    }

    setData(null);
    setAppliedFilters(next);
  }

  function handleClear() {
    setFilterErrors({});
    setDraftFilters(EMPTY_ANALYTICS_FILTERS);

    if (!hasAnalyticsFilters(appliedFilters)) {
      if (error) setReloadToken((token) => token + 1);
      return;
    }

    setData(null);
    setAppliedFilters(EMPTY_ANALYTICS_FILTERS);
  }

  function handleRetry() {
    setReloadToken((token) => token + 1);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-400">
            Operations intelligence
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Journey &amp; financial analytics
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Global booking, journey, payment and refund performance. Every figure
            on this page comes from the analytics API.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-slate-900/60 px-4 py-3 lg:min-w-72">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Report updated
            </p>
            {data ? (
              <Badge tone={data.range ? "blue" : "slate"}>
                {data.range ? "Date scoped" : "No date filter"}
              </Badge>
            ) : null}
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
          {data?.range ? (
            <p className="mt-0.5 text-[11px] text-slate-400">
              {formatDateKey(data.range.from)} – {formatDateKey(data.range.to)}
            </p>
          ) : null}
        </div>
      </header>

      {forbidden ? (
        <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
          <h2 className="text-base font-semibold text-white">Access denied</h2>
          <p className="mt-1 text-sm text-slate-400">
            Global analytics requires the analytics read-all permission and an
            administrator role.
          </p>
        </section>
      ) : (
        <>
          <AnalyticsFiltersForm
            values={draftFilters}
            applied={appliedFilters}
            errors={filterErrors}
            loading={loading}
            trainOptions={trainOptions}
            routeOptions={routeOptions}
            referencesLoading={referencesLoading}
            referencesError={referencesError}
            appliedScope={appliedScope}
            onChange={handleFilterChange}
            onApply={handleApply}
            onClear={handleClear}
            onRetryReferences={() => setReferencesToken((token) => token + 1)}
          />

          <p className="sr-only" role="status">
            {loading
              ? "Loading analytics report"
              : error
                ? "Analytics report could not be loaded"
                : data
                  ? "Analytics report updated"
                  : ""}
          </p>

          {error ? (
            <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
              <h2 className="text-base font-semibold text-white">
                Report unavailable
              </h2>
              <p className="mt-1 text-sm text-slate-400">{error}</p>
              <p className="mt-1 text-xs text-slate-400">
                Adjust the filters if the request was rejected, or try the same
                report again.
              </p>
              <Button variant="secondary" className="mt-4" onClick={handleRetry}>
                Try again
              </Button>
            </section>
          ) : loading || !data ? (
            <AnalyticsSkeleton />
          ) : (
            <div className="space-y-6">
              {isAnalyticsSnapshotEmpty(data) ? (
                <Alert variant="info">
                  No booking, journey, payment or refund activity matches the
                  applied filters. Widen the date range or clear the Train and Route
                  filters.
                </Alert>
              ) : null}

              <AnalyticsSummary
                summary={data.summary}
                refundSummary={data.refundSummary}
              />

              <section aria-labelledby="analytics-trends-heading" className="space-y-3">
                <div>
                  <h2
                    id="analytics-trends-heading"
                    className="text-sm font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Daily trends
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Asia/Dhaka calendar buckets from the analytics API.
                  </p>
                </div>

                <div className="grid gap-4 xl:grid-cols-3">
                  <TrendChart
                    title="Booking creation trend"
                    description="Valid bookings created per Asia/Dhaka day."
                    points={data.dailyBookingCreationSeries.map((point) => ({
                      dateKey: point.dateKey,
                      primary: point.bookingCount,
                      secondary: point.travellerJourneys,
                    }))}
                    primaryLabel="Bookings"
                    secondaryLabel="Traveller-journeys"
                    primaryColor="#3b82f6"
                    valueFormatter={formatCount}
                    emptyMessage="No booking-creation activity was recorded for this scope."
                    footnote="Grouped by booking creation date. Booking value is not revenue."
                    gradientId="analytics-booking-gradient"
                  />
                  <TrendChart
                    title="Journey trend"
                    description="Traveller-journeys grouped by journey date."
                    points={data.dailyJourneySeries.map((point) => ({
                      dateKey: point.dateKey,
                      primary: point.travellerJourneys,
                      secondary: point.bookingCount,
                    }))}
                    primaryLabel="Traveller-journeys"
                    secondaryLabel="Bookings"
                    primaryColor="#10b981"
                    valueFormatter={formatCount}
                    emptyMessage="No journey activity was recorded for this scope."
                    footnote="Grouped by journey date, never by booking status such as COMPLETED."
                    gradientId="analytics-journey-gradient"
                  />
                  <TrendChart
                    title="Paid revenue trend"
                    description="PAID BDT payments grouped by capture day."
                    points={data.dailyPaidRevenueSeries.map((point) => ({
                      dateKey: point.dateKey,
                      primary: point.paidAmount,
                    }))}
                    primaryLabel="Paid revenue"
                    primaryColor="#f59e0b"
                    valueFormatter={formatBdt}
                    emptyMessage="No PAID payment activity was recorded for this scope."
                    footnote="Grouped by payment capture time. Unapplied captures still count here."
                    gradientId="analytics-revenue-gradient"
                  />
                </div>

                <p className="text-[11px] leading-5 text-slate-400">
                  Daily charts show up to the latest 90 buckets. Summary cards and
                  breakdown tables cover the full applied scope.
                </p>
              </section>

              <section
                aria-labelledby="analytics-breakdowns-heading"
                className="space-y-3"
              >
                <div>
                  <h2
                    id="analytics-breakdowns-heading"
                    className="text-sm font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Breakdowns
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Top performers and the current status mix for the applied scope.
                  </p>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <BreakdownPanel
                    title="Train-wise bookings"
                    description="Top trains by booking count for the journey-date range."
                    rows={data.trainBreakdown.map((row) => ({
                      key: row.trainId ?? `unknown-train-${row.trainName}`,
                      label: row.trainName,
                      count: row.bookingCount,
                      secondary: row.travellerJourneys,
                      amount: row.bookingAmount,
                    }))}
                    secondaryLabel="traveller-journeys"
                    emptyMessage="No train-wise bookings were recorded for this scope."
                    barClassName="bg-blue-500/80"
                  />
                  <BreakdownPanel
                    title="Route-wise bookings"
                    description="Top routes by booking count for the journey-date range."
                    rows={data.routeBreakdown.map((row) => ({
                      key: row.routeId ?? `unknown-route-${row.routeName}`,
                      label: row.routeName,
                      count: row.bookingCount,
                      secondary: row.travellerJourneys,
                      amount: row.bookingAmount,
                    }))}
                    secondaryLabel="traveller-journeys"
                    emptyMessage="No route-wise bookings were recorded for this scope."
                    barClassName="bg-emerald-500/80"
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <StatusBreakdownPanel
                    title="Booking status"
                    description="Current status of valid bookings in scope."
                    kind="booking"
                    rows={data.bookingStatusBreakdown.map((row) => ({
                      status: row.status,
                      count: row.bookingCount,
                      amount: row.bookingAmount,
                    }))}
                    emptyMessage="No booking statuses were recorded for this scope."
                  />
                  <StatusBreakdownPanel
                    title="Payment status"
                    description="BDT payment attempts by status in scope."
                    kind="payment"
                    rows={data.paymentStatusBreakdown.map((row) => ({
                      status: row.status,
                      count: row.paymentCount,
                      amount: row.paymentAmount,
                    }))}
                    emptyMessage="No payment attempts were recorded for this scope."
                  />
                </div>
              </section>

              <AnalyticsReconciliation indicators={data.paymentReconciliation} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
