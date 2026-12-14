import { PERMISSIONS } from "@/config/permissions.config";
import { GLOBAL_ROLES, ROLES } from "@/config/roles.config";
import { ForbiddenError, ValidationError } from "@/lib/api-error";
import { hasPermission } from "@/lib/permissions";
import type { CurrentUser } from "@/lib/session";
import { analyticsRepository } from "@/repositories/analytics.repository";
import type {
  AdminAnalyticsResult,
  AnalyticsDateRange,
  AnalyticsRangeResponse,
  PassengerAnalyticsResult,
} from "@/types/analytics.types";
import { addDays, isValidDateKey, parseDateKey } from "@/utils/date-time";
import {
  ANALYTICS_DEFAULT_HISTORY_LIMIT,
  ANALYTICS_DEFAULT_TOP_N,
  ANALYTICS_MAX_HISTORY_LIMIT,
  ANALYTICS_MAX_RANGE_DAYS,
  ANALYTICS_MAX_TOP_N,
  type AdminAnalyticsQuery,
  type PassengerAnalyticsQuery,
} from "@/validations/analytics.schema";

const DAY_MS = 86_400_000;
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

interface NormalizedAnalyticsWindow {
  range?: AnalyticsDateRange;
  dateRange?: AnalyticsRangeResponse;
}

function assertAdminAnalyticsAccess(user: CurrentUser): void {
  if (
    !GLOBAL_ROLES.includes(user.role) ||
    !hasPermission(user.role, PERMISSIONS.ANALYTICS_READ_ALL)
  ) {
    throw new ForbiddenError("Analytics access is limited to administrators");
  }
}

function assertPassengerAnalyticsAccess(user: CurrentUser): void {
  if (user.role !== ROLES.PASSENGER) {
    throw new ForbiddenError("Passenger analytics are limited to passenger accounts");
  }
}

function normalizeDateKey(
  value: string | undefined,
  field: "from" | "to",
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !isValidDateKey(value)) {
    throw new ValidationError(`${field} must be a valid YYYY-MM-DD date`);
  }
  return value;
}

/**
 * Normalizes optional inclusive date keys to a Dhaka-midnight range. Both
 * sides must be supplied together so a one-sided filter can never become an
 * unbounded aggregation; when omitted, the repository's own caps apply.
 */
function normalizeAnalyticsWindow(query: {
  from?: string;
  to?: string;
}): NormalizedAnalyticsWindow {
  const fromKey = normalizeDateKey(query.from, "from");
  const toKey = normalizeDateKey(query.to, "to");

  if (!fromKey && !toKey) return {};
  if (!fromKey || !toKey) {
    throw new ValidationError("Provide both from and to date filters");
  }

  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);

  if (from.getTime() > to.getTime()) {
    throw new ValidationError("from must be on or before to");
  }

  const inclusiveDays =
    Math.floor((to.getTime() - from.getTime()) / DAY_MS) + 1;
  if (inclusiveDays > ANALYTICS_MAX_RANGE_DAYS) {
    throw new ValidationError(
      `Date range cannot exceed ${ANALYTICS_MAX_RANGE_DAYS} days`,
    );
  }

  return {
    // Repository ranges are inclusive from, exclusive to.
    range: { from, to: addDays(to, 1) },
    dateRange: { from: fromKey, to: toKey },
  };
}

function normalizeObjectId(
  value: string | undefined,
  field: "trainId" | "routeId",
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !OBJECT_ID_PATTERN.test(value)) {
    throw new ValidationError(`${field} must be a valid ObjectId`);
  }
  return value;
}

function normalizeLimit(
  value: number | undefined,
  fallback: number,
  maximum: number,
): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(maximum, Math.max(1, Math.trunc(value)));
}

/** Removes a repository result timestamp; the service exposes one `asOf`. */
function omitAsOf<T extends { asOf: Date }>(value: T): Omit<T, "asOf"> {
  const { asOf, ...rest } = value;
  void asOf;
  return rest;
}

export const analyticsService = {
  /**
   * Admin snapshot plus range-filtered breakdowns. Every repository call gets
   * the same server-derived `asOf`, so pending expiry and display timestamps
   * cannot disagree within one response.
   */
  async getAdminAnalytics(
    user: CurrentUser,
    query: AdminAnalyticsQuery,
  ): Promise<AdminAnalyticsResult> {
    assertAdminAnalyticsAccess(user);

    const asOf = new Date();
    const { range, dateRange } = normalizeAnalyticsWindow(query);
    const rangeOptions = range ? { range } : {};
    const limit = normalizeLimit(
      query.limit,
      ANALYTICS_DEFAULT_TOP_N,
      ANALYTICS_MAX_TOP_N,
    );
    const trainId = normalizeObjectId(query.trainId, "trainId");
    const routeId = normalizeObjectId(query.routeId, "routeId");
    const scope = {
      ...(trainId ? { trainId } : {}),
      ...(routeId ? { routeId } : {}),
    };

    const [
      summary,
      bookingStatus,
      paymentStatus,
      dailyBookingCreation,
      dailyJourney,
      dailyRevenue,
      trains,
      routes,
      refunds,
    ] = await Promise.all([
      analyticsRepository.getAdminSummary({ now: asOf, ...rangeOptions, ...scope }),
      analyticsRepository.getBookingStatusBreakdown({
        now: asOf,
        ...rangeOptions,
        ...scope,
      }),
      analyticsRepository.getPaymentStatusBreakdown({
        now: asOf,
        ...rangeOptions,
        ...scope,
      }),
      analyticsRepository.getDailyBookingCreationSeries({
        now: asOf,
        ...rangeOptions,
        ...scope,
      }),
      analyticsRepository.getDailyJourneyDateSeries({
        now: asOf,
        ...rangeOptions,
        ...scope,
      }),
      analyticsRepository.getDailyPaidRevenueSeries({
        now: asOf,
        ...rangeOptions,
        ...scope,
      }),
      analyticsRepository.getTrainBreakdown({
        now: asOf,
        ...rangeOptions,
        limit,
        ...scope,
      }),
      analyticsRepository.getRouteBreakdown({
        now: asOf,
        ...rangeOptions,
        limit,
        ...scope,
      }),
      analyticsRepository.getRefundSummary({ now: asOf, ...rangeOptions, ...scope }),
    ]);

    const {
      totalValidBookings,
      confirmedBookings,
      travellerJourneys,
      grossPaidAmount,
      pendingPaymentAmount,
      processedRefundAmount,
      approvedRefundLiability,
      netCollectedAmount,
      failedPaymentAttempts,
      paymentReconciliation,
    } = summary;

    return {
      asOf,
      ...(dateRange ? { range: dateRange } : {}),
      summary: {
        totalValidBookings,
        confirmedBookings,
        travellerJourneys,
        grossPaidAmount,
        pendingPaymentAmount,
        processedRefundAmount,
        approvedRefundLiability,
        netCollectedAmount,
        failedPaymentAttempts,
      },
      bookingStatusBreakdown: bookingStatus.rows,
      paymentStatusBreakdown: paymentStatus.rows,
      dailyBookingCreationSeries: dailyBookingCreation.points,
      dailyJourneySeries: dailyJourney.points,
      dailyPaidRevenueSeries: dailyRevenue.points,
      trainBreakdown: trains.rows,
      routeBreakdown: routes.rows,
      refundSummary: omitAsOf(refunds),
      paymentReconciliation,
    };
  },

  /**
   * Passenger-owned analytics. The owner id is always the authenticated
   * session user; no query/body field can supply or override it.
   */
  async getPassengerAnalytics(
    user: CurrentUser,
    query: PassengerAnalyticsQuery,
  ): Promise<PassengerAnalyticsResult> {
    assertPassengerAnalyticsAccess(user);

    const asOf = new Date();
    const { range, dateRange } = normalizeAnalyticsWindow(query);
    const rangeOptions = range ? { range } : {};
    const limit = normalizeLimit(
      query.limit,
      ANALYTICS_DEFAULT_HISTORY_LIMIT,
      ANALYTICS_MAX_HISTORY_LIMIT,
    );

    const [summary, history] = await Promise.all([
      analyticsRepository.getPassengerSummary(user.id, { now: asOf }),
      analyticsRepository.getPassengerJourneyHistory(user.id, {
        now: asOf,
        ...rangeOptions,
        limit,
      }),
    ]);

    return {
      asOf,
      ...(dateRange ? { range: dateRange } : {}),
      summary: omitAsOf(summary),
      journeyHistory: {
        rows: history.rows,
        hasMore: history.hasMore,
      },
    };
  },
};
