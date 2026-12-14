import type { BadgeTone } from "@/components/ui/badge";
import type { BookingStatus } from "@/constants/booking-status";
import type { PaymentStatus } from "@/constants/payment-status";
import type { AdminAnalyticsResult } from "@/types/analytics.types";
import { BD_TIME_ZONE, isValidDateKey, parseDateKey } from "@/utils/date-time";

/** JSON transport shape: the API's `asOf` arrives as an ISO string. */
export type AdminAnalyticsData = Omit<AdminAnalyticsResult, "asOf"> & {
  asOf: string;
};

export interface AnalyticsFilters {
  from: string;
  to: string;
  trainId: string;
  routeId: string;
}

export interface AnalyticsFilterErrors {
  from?: string;
  to?: string;
}

export const EMPTY_ANALYTICS_FILTERS: AnalyticsFilters = {
  from: "",
  to: "",
  trainId: "",
  routeId: "",
};

/** Mirrors the server-side guard in `analytics.schema.ts`. */
export const ANALYTICS_MAX_RANGE_DAYS = 366;

const DAY_MS = 86_400_000;

/**
 * South Asian grouping (1,25,000) with Latin digits, so BDT amounts stay
 * familiar to Bangladeshi operators without mixing in Bengali numerals.
 */
const INTEGER_FORMATTER = new Intl.NumberFormat("bn-BD", {
  numberingSystem: "latn",
  maximumFractionDigits: 0,
});

const DECIMAL_FORMATTER = new Intl.NumberFormat("bn-BD", {
  numberingSystem: "latn",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: BD_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: BD_TIME_ZONE,
  day: "2-digit",
  month: "short",
});

const AS_OF_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: BD_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function safeNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** Integer counts with Bangladeshi grouping, e.g. `12,34,567`. */
export function formatCount(value: number): string {
  return INTEGER_FORMATTER.format(safeNumber(value));
}

/** BDT amounts. Approved refund liability is never folded into this value. */
export function formatBdt(value: number): string {
  const amount = safeNumber(value);
  const sign = amount < 0 ? "-" : "";
  return `${sign}BDT ${DECIMAL_FORMATTER.format(Math.abs(amount))}`;
}

/** Compact axis labels: 1.2L / 3.4Cr are common in Bangladeshi reports. */
export function formatAxisNumber(value: number): string {
  const amount = safeNumber(value);
  const magnitude = Math.abs(amount);

  if (magnitude >= 10_000_000) {
    return `${DECIMAL_FORMATTER.format(amount / 10_000_000)}Cr`;
  }
  if (magnitude >= 100_000) {
    return `${DECIMAL_FORMATTER.format(amount / 100_000)}L`;
  }
  if (magnitude >= 1_000) {
    return `${DECIMAL_FORMATTER.format(amount / 1_000)}k`;
  }
  return INTEGER_FORMATTER.format(amount);
}

export function formatAsOf(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Unavailable";
  return `${AS_OF_FORMATTER.format(date)} (Asia/Dhaka)`;
}

/** `YYYY-MM-DD` Asia/Dhaka bucket -> a readable day, or `Unknown`. */
export function formatDateKey(value: string): string {
  if (!isValidDateKey(value)) return "Unknown";
  return DATE_FORMATTER.format(parseDateKey(value));
}

export function formatDateKeyShort(value: string): string {
  if (!isValidDateKey(value)) return "Unknown";
  return SHORT_DATE_FORMATTER.format(parseDateKey(value));
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  COMPLETED: "Completed",
  REFUNDED: "Refunded",
  PAYMENT_REVIEW: "Payment review",
  INITIATED: "Initiated",
  PAID: "Paid",
  FAILED: "Failed",
};

export function formatStatusLabel(status: string): string {
  return (
    STATUS_LABELS[status] ??
    status
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/(^|\s)\S/g, (character) => character.toUpperCase())
  );
}

export function bookingStatusTone(status: BookingStatus): BadgeTone {
  switch (status) {
    case "CONFIRMED":
    case "COMPLETED":
      return "green";
    case "PENDING":
      return "amber";
    case "PAYMENT_REVIEW":
      return "red";
    default:
      return "slate";
  }
}

export function paymentStatusTone(status: PaymentStatus): BadgeTone {
  switch (status) {
    case "PAID":
      return "green";
    case "PENDING":
    case "INITIATED":
      return "amber";
    case "FAILED":
      return "red";
    default:
      return "slate";
  }
}

const STATUS_COLORS: Record<string, string> = {
  CONFIRMED: "#10b981",
  COMPLETED: "#3b82f6",
  PAID: "#10b981",
  PENDING: "#f59e0b",
  INITIATED: "#f59e0b",
  PAYMENT_REVIEW: "#ef4444",
  FAILED: "#ef4444",
  CANCELLED: "#64748b",
  EXPIRED: "#94a3b8",
  REFUNDED: "#8b5cf6",
};

export function statusColor(status: string): string {
  return STATUS_COLORS[status] ?? "#64748b";
}

function utcDay(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/** Inclusive day count for two valid `YYYY-MM-DD` keys. */
export function inclusiveDayCount(from: string, to: string): number {
  if (!isValidDateKey(from) || !isValidDateKey(to)) return 0;
  return Math.floor((utcDay(to) - utcDay(from)) / DAY_MS) + 1;
}

/**
 * Client-side mirror of the API's date rules: both sides together, ordered,
 * and capped at 366 days. Server validation remains the authority.
 */
export function validateAnalyticsFilters(
  filters: AnalyticsFilters,
): AnalyticsFilterErrors {
  const from = filters.from.trim();
  const to = filters.to.trim();
  const errors: AnalyticsFilterErrors = {};

  if (!from && !to) return errors;

  if (!from) {
    errors.from = "Choose a From date to use a date range.";
    return errors;
  }
  if (!to) {
    errors.to = "Choose a To date to use a date range.";
    return errors;
  }
  if (!isValidDateKey(from)) errors.from = "Enter a valid From date.";
  if (!isValidDateKey(to)) errors.to = "Enter a valid To date.";
  if (errors.from || errors.to) return errors;

  const days = inclusiveDayCount(from, to);
  if (days < 1) {
    errors.to = "To date must be on or after the From date.";
  } else if (days > ANALYTICS_MAX_RANGE_DAYS) {
    errors.to = `Date range cannot exceed ${ANALYTICS_MAX_RANGE_DAYS} days.`;
  }

  return errors;
}

export function hasAnalyticsFilterErrors(errors: AnalyticsFilterErrors): boolean {
  return Boolean(errors.from || errors.to);
}

export function normalizeAnalyticsFilters(filters: AnalyticsFilters): AnalyticsFilters {
  return {
    from: filters.from.trim(),
    to: filters.to.trim(),
    trainId: filters.trainId,
    routeId: filters.routeId,
  };
}

export function filtersEqual(a: AnalyticsFilters, b: AnalyticsFilters): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    a.trainId === b.trainId &&
    a.routeId === b.routeId
  );
}

export function hasAnalyticsFilters(filters: AnalyticsFilters): boolean {
  return Boolean(filters.from || filters.to || filters.trainId || filters.routeId);
}

export function buildAdminAnalyticsPath(filters: AnalyticsFilters = EMPTY_ANALYTICS_FILTERS): string {
  const normalized = normalizeAnalyticsFilters(filters);
  const searchParams = new URLSearchParams();

  // Dates are only meaningful as a pair; the caller validates before fetching.
  if (normalized.from && normalized.to) {
    searchParams.set("from", normalized.from);
    searchParams.set("to", normalized.to);
  }
  if (normalized.trainId) searchParams.set("trainId", normalized.trainId);
  if (normalized.routeId) searchParams.set("routeId", normalized.routeId);

  const query = searchParams.toString();
  return query ? `/api/v1/analytics/admin?${query}` : "/api/v1/analytics/admin";
}

export function analyticsScopeLabel(
  filters: AnalyticsFilters,
  trainName?: string,
  routeName?: string,
): string {
  const parts: string[] = [];

  if (filters.from && filters.to) {
    parts.push(`${formatDateKey(filters.from)} – ${formatDateKey(filters.to)}`);
  } else if (filters.from || filters.to) {
    parts.push("Incomplete date range");
  }
  if (filters.trainId) parts.push(`Train: ${trainName || "selected"}`);
  if (filters.routeId) parts.push(`Route: ${routeName || "selected"}`);

  return parts.length > 0 ? parts.join(" · ") : "All records";
}

/** Used only to show a friendlier zero-state; cards still render real values. */
export function isAnalyticsSnapshotEmpty(data: AdminAnalyticsData): boolean {
  const summary = data.summary;

  return (
    summary.totalValidBookings === 0 &&
    summary.confirmedBookings === 0 &&
    summary.travellerJourneys === 0 &&
    summary.grossPaidAmount === 0 &&
    summary.pendingPaymentAmount === 0 &&
    summary.processedRefundAmount === 0 &&
    summary.approvedRefundLiability === 0 &&
    summary.failedPaymentAttempts === 0 &&
    data.bookingStatusBreakdown.length === 0 &&
    data.paymentStatusBreakdown.length === 0 &&
    data.dailyBookingCreationSeries.length === 0 &&
    data.dailyJourneySeries.length === 0 &&
    data.dailyPaidRevenueSeries.length === 0 &&
    data.trainBreakdown.length === 0 &&
    data.routeBreakdown.length === 0 &&
    data.refundSummary.totalCount === 0
  );
}
