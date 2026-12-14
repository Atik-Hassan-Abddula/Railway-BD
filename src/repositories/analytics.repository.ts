import { Types, type PipelineStage } from "mongoose";
import { calculateNetCollected, classifyJourneyDate } from "@/lib/analytics";
import { connectToDatabase } from "@/lib/mongodb";
import { BookingModel } from "@/models/booking.model";
import { PaymentModel } from "@/models/payment.model";
import { RefundModel } from "@/models/refund.model";
import type {
  AdminAnalyticsSummary,
  AnalyticsAdminOptions,
  AnalyticsClockOptions,
  AnalyticsDateRange,
  AnalyticsRangeOptions,
  AnalyticsScopeOptions,
  AnalyticsSeriesOptions,
  AnalyticsTopNOptions,
  BookingStatusBreakdown,
  BookingStatusBreakdownRow,
  DailyBookingCreationPoint,
  DailyBookingCreationSeries,
  DailyJourneyDatePoint,
  DailyJourneyDateSeries,
  DailyPaidRevenuePoint,
  DailyPaidRevenueSeries,
  PassengerAnalyticsSummary,
  PassengerJourneyHistory,
  PassengerJourneyHistoryRow,
  PaymentReconciliationResult,
  PaymentStatusBreakdown,
  PaymentStatusBreakdownRow,
  RefundSummary,
  RouteBreakdown,
  RouteBreakdownRow,
  TrainBreakdown,
  TrainBreakdownRow,
} from "@/types/analytics.types";
import { BD_TIME_ZONE, toJourneyDateKey } from "@/utils/date-time";

/**
 * Read-only analytics aggregations.
 *
 * Ownership for passenger queries is always the authenticated user id passed
 * by the service layer. No method accepts an owner id from request query
 * parameters, and no passenger read projects identity documents, contact
 * details, gateway evidence, bank/card metadata or refund notes.
 */

const INCOMPLETE_CREATION_STATES = ["HOLDING", "RECOVERING"] as const;
const CONFIRMED_BOOKING_STATUSES = ["CONFIRMED", "COMPLETED"] as const;
const UNKNOWN_DATE_KEY = "UNKNOWN";
const UNKNOWN_DATE_SORT_KEY = "9999-12-31";
const UNKNOWN_TRAIN_NAME = "Unknown train";
const UNKNOWN_ROUTE_NAME = "Unknown route";

const DEFAULT_TOP_N = 10;
const MAX_TOP_N = 100;
const DEFAULT_SERIES_POINTS = 90;
const MAX_SERIES_POINTS = 366;
const DEFAULT_HISTORY_LIMIT = 20;
const MAX_HISTORY_LIMIT = 100;

/** Collection names are fixed by the existing models; no new collection. */
const COLLECTIONS = {
  bookings: "bookings",
  payments: "payments",
  schedules: "schedules",
  trains: "trains",
  routes: "routes",
} as const;

type MongoFilter = Record<string, unknown>;
type RawRow = Record<string, unknown>;

interface RawBookingSummaryRow {
  totalValidBookings?: unknown;
  confirmedBookings?: unknown;
  travellerJourneys?: unknown;
  paymentReviewBookingCount?: unknown;
  bookingValue?: unknown;
}

interface RawPendingPaymentRow {
  pendingPaymentAmount?: unknown;
  pendingBookingCount?: unknown;
}

interface RawPaymentMetricsRow {
  grossPaidAmount?: unknown;
  paidPaymentCount?: unknown;
  failedPaymentAttempts?: unknown;
  paidButUnappliedCount?: unknown;
  paidButUnappliedAmount?: unknown;
  reviewRequiredCount?: unknown;
  reviewRequiredAmount?: unknown;
  capturedButNotPaidCount?: unknown;
  capturedButNotPaidAmount?: unknown;
}

interface RawPaidPaymentRow {
  paidAmount?: unknown;
  paidPaymentCount?: unknown;
}

interface RawRefundSummaryRow {
  totalCount?: unknown;
  processedCount?: unknown;
  processedAmount?: unknown;
  approvedCount?: unknown;
  approvedLiabilityAmount?: unknown;
  pendingCount?: unknown;
  rejectedCount?: unknown;
  failedCount?: unknown;
}

interface RawDateBucketRow {
  dateKey?: unknown;
  bookingCount?: unknown;
  travellerJourneys?: unknown;
  bookingAmount?: unknown;
  paymentCount?: unknown;
  paidAmount?: unknown;
}

interface RawBreakdownRow {
  _id?: unknown;
  name?: unknown;
  trainId?: unknown;
  trainName?: unknown;
  routeId?: unknown;
  routeName?: unknown;
  bookingCount?: unknown;
  travellerJourneys?: unknown;
  bookingAmount?: unknown;
}

interface RawJourneyHistoryRow {
  _id?: unknown;
  reference?: unknown;
  journeyDate?: unknown;
  bookingStatus?: unknown;
  paymentStatus?: unknown;
  travellerJourneys?: unknown;
  totalAmount?: unknown;
  trainId?: unknown;
  trainName?: unknown;
  routeId?: unknown;
  routeName?: unknown;
  createdAt?: unknown;
}

function asNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (value === null || value === undefined || value === "") return 0;

  // Decimal128/Long values expose a lossless string representation.
  const parsed = Number(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

function asCount(value: unknown): number {
  return Math.max(0, Math.trunc(asNumber(value)));
}

function asString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function asDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function resolveAsOf(now?: Date): Date {
  if (now === undefined) return new Date();
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new RangeError("Analytics clock override must be a valid Date");
  }
  return now;
}

function resolveLimit(
  limit: number | undefined,
  fallback: number,
  maximum: number,
): number {
  if (limit === undefined) return fallback;
  if (!Number.isFinite(limit)) return fallback;
  return Math.min(maximum, Math.max(1, Math.trunc(limit)));
}

function assertRange(range?: AnalyticsDateRange): void {
  if (!range) return;

  for (const [name, value] of [
    ["from", range.from],
    ["to", range.to],
  ] as const) {
    if (value !== undefined && (!(value instanceof Date) || Number.isNaN(value.getTime()))) {
      throw new RangeError(`Analytics range ${name} must be a valid Date`);
    }
  }

  if (range.from && range.to && range.from.getTime() >= range.to.getTime()) {
    throw new RangeError("Analytics range must have from < to");
  }
}

function mergeFilters(...filters: MongoFilter[]): MongoFilter {
  const nonEmpty = filters.filter((filter) => Object.keys(filter).length > 0);
  if (nonEmpty.length === 0) return {};
  if (nonEmpty.length === 1) return nonEmpty[0];
  return { $and: nonEmpty };
}

/** Inclusive `from`, exclusive `to`. */
function rangeFilter(field: string, range?: AnalyticsDateRange): MongoFilter {
  assertRange(range);
  if (!range) return {};

  const condition: Record<string, Date> = {};
  if (range.from) condition.$gte = range.from;
  if (range.to) condition.$lt = range.to;

  return Object.keys(condition).length > 0 ? { [field]: condition } : {};
}

/**
 * Missing creationState is valid: `$nin` also matches documents where the
 * field is absent. Only interrupted creations are excluded.
 */
function validBookingFilter(): MongoFilter {
  return { creationState: { $nin: [...INCOMPLETE_CREATION_STATES] } };
}

/** Payment amounts are BDT; a legacy missing currency keeps the model default. */
function bdtCurrencyFilter(): MongoFilter {
  return {
    $or: [{ currency: "BDT" }, { currency: { $exists: false } }, { currency: null }],
  };
}

function requireOwnerId(userId: string): string {
  if (typeof userId !== "string" || userId.trim() === "") {
    throw new TypeError("Passenger analytics require an authenticated user id");
  }
  return userId;
}

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

interface ResolvedAnalyticsScope {
  trainId?: Types.ObjectId;
  routeId?: Types.ObjectId;
}

function resolveScopeObjectId(
  value: string | undefined,
  field: "trainId" | "routeId",
): Types.ObjectId | undefined {
  if (value === undefined) return undefined;
  if (!OBJECT_ID_PATTERN.test(value)) {
    throw new RangeError(`Analytics ${field} must be a valid ObjectId`);
  }
  return new Types.ObjectId(value);
}

function resolveAnalyticsScope(
  scope?: AnalyticsScopeOptions,
): ResolvedAnalyticsScope | null {
  const trainId = resolveScopeObjectId(scope?.trainId, "trainId");
  const routeId = resolveScopeObjectId(scope?.routeId, "routeId");
  if (!trainId && !routeId) return null;
  return { trainId, routeId };
}

function scheduleScopeMatch(scope: ResolvedAnalyticsScope): MongoFilter {
  const match: MongoFilter = {};
  if (scope.trainId) match["__analyticsSchedule.trainId"] = scope.trainId;
  if (scope.routeId) match["__analyticsSchedule.routeId"] = scope.routeId;
  return match;
}

/**
 * Admin-only scope filter for booking pipelines. The schedule is joined only
 * when a train/route filter is present, so unfiltered analytics keep their
 * existing pipelines and index usage.
 */
function bookingScopeStages(scopeOptions?: AnalyticsScopeOptions): PipelineStage[] {
  const scope = resolveAnalyticsScope(scopeOptions);
  if (!scope) return [];

  return [
    {
      $lookup: {
        from: COLLECTIONS.schedules,
        let: { scheduleId: "$scheduleId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$scheduleId"] } } },
          { $project: { _id: 0, trainId: 1, routeId: 1 } },
          { $limit: 1 },
        ],
        as: "__analyticsSchedule",
      },
    },
    { $unwind: { path: "$__analyticsSchedule", preserveNullAndEmptyArrays: true } },
    { $match: scheduleScopeMatch(scope) },
    { $project: { __analyticsSchedule: 0 } },
  ];
}

/**
 * Scope filter for payment/refund pipelines. Both collections reference their
 * booking, which in turn references the schedule carrying trainId/routeId.
 */
function bookingLinkedScopeStages(
  scopeOptions?: AnalyticsScopeOptions,
): PipelineStage[] {
  const scope = resolveAnalyticsScope(scopeOptions);
  if (!scope) return [];

  return [
    {
      $lookup: {
        from: COLLECTIONS.bookings,
        let: { bookingId: "$bookingId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$bookingId"] } } },
          { $project: { _id: 0, scheduleId: 1 } },
          { $limit: 1 },
        ],
        as: "__analyticsBooking",
      },
    },
    { $unwind: { path: "$__analyticsBooking", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: COLLECTIONS.schedules,
        let: { scheduleId: "$__analyticsBooking.scheduleId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$scheduleId"] } } },
          { $project: { _id: 0, trainId: 1, routeId: 1 } },
          { $limit: 1 },
        ],
        as: "__analyticsSchedule",
      },
    },
    { $unwind: { path: "$__analyticsSchedule", preserveNullAndEmptyArrays: true } },
    { $match: scheduleScopeMatch(scope) },
    { $project: { __analyticsBooking: 0, __analyticsSchedule: 0 } },
  ];
}

function dateKeyExpression(field: string): Record<string, unknown> {
  return {
    $dateToString: {
      format: "%Y-%m-%d",
      date: field,
      timezone: BD_TIME_ZONE,
      onNull: UNKNOWN_DATE_KEY,
    },
  };
}

/**
 * Keeps the most recent `limit` calendar buckets, including the UNKNOWN bucket
 * when legacy records have no date. The final ascending sort is display-ready.
 */
function latestDateBucketTail(
  limit: number,
  fields: readonly string[],
): PipelineStage[] {
  const projection: MongoFilter = { _id: 0, dateKey: "$_id" };
  for (const field of fields) projection[field] = 1;

  return [
    {
      $addFields: {
        __dateKeySort: {
          $cond: [{ $eq: ["$_id", UNKNOWN_DATE_KEY] }, UNKNOWN_DATE_SORT_KEY, "$_id"],
        },
      },
    },
    { $sort: { __dateKeySort: -1 } },
    { $limit: limit },
    { $sort: { _id: 1 } },
    { $project: projection },
  ];
}

function bookingMetricProjection(includeScheduleId = false) {
  return {
    status: 1,
    ...(includeScheduleId ? { scheduleId: 1 } : {}),
    totalAmount: { $ifNull: ["$totalAmount", 0] },
    passengerCount: { $size: { $ifNull: ["$passengerIds", []] } },
  };
}

/**
 * Top-N named rows plus the single missing-master-data row. The unknown row is
 * deliberately outside the N cap, so bookings with a missing schedule/train/
 * route are never silently dropped from the breakdown.
 */
function topNBreakdownTail(
  limit: number,
  projection: MongoFilter,
): PipelineStage[] {
  return [
    {
      $facet: {
        ranked: [
          // A resolved master-data name is what makes a row rankable.
          { $match: { name: { $ne: null } } },
          { $sort: { bookingCount: -1, _id: 1 } },
          { $limit: limit },
        ],
        unknown: [
          { $match: { name: null } },
          {
            $group: {
              _id: null,
              name: { $first: "$name" },
              bookingCount: { $sum: "$bookingCount" },
              travellerJourneys: { $sum: "$travellerJourneys" },
              bookingAmount: { $sum: "$bookingAmount" },
            },
          },
          { $limit: 1 },
        ],
      },
    },
    { $project: { rows: { $concatArrays: ["$ranked", "$unknown"] } } },
    { $unwind: "$rows" },
    { $replaceRoot: { newRoot: "$rows" } },
    { $project: projection },
  ];
}

function bookingSummaryPipeline(
  ownerId?: string,
  scope?: AnalyticsScopeOptions,
  range?: AnalyticsDateRange,
): PipelineStage[] {
  const match = mergeFilters(
    validBookingFilter(),
    ownerId ? { userId: ownerId } : {},
    rangeFilter("createdAt", range),
  );

  return [
    { $match: match },
    ...bookingScopeStages(scope),
    {
      $project: {
        status: 1,
        totalAmount: { $ifNull: ["$totalAmount", 0] },
        passengerCount: { $size: { $ifNull: ["$passengerIds", []] } },
      },
    },
    {
      $group: {
        _id: null,
        totalValidBookings: { $sum: 1 },
        confirmedBookings: {
          $sum: {
            $cond: [{ $in: ["$status", [...CONFIRMED_BOOKING_STATUSES]] }, 1, 0],
          },
        },
        travellerJourneys: { $sum: "$passengerCount" },
        bookingValue: { $sum: "$totalAmount" },
        paymentReviewBookingCount: {
          $sum: { $cond: [{ $eq: ["$status", "PAYMENT_REVIEW"] }, 1, 0] },
        },
      },
    },
  ];
}

/**
 * A booking is pending-payment eligible under the same rules as the pure
 * helper: valid creation, PENDING, not marked PAID, not expired, and no PAID
 * payment. The anti-join uses `$limit: 1`, so a booking cannot be duplicated.
 */
function pendingPaymentPipeline(
  now: Date,
  ownerId?: string,
  scope?: AnalyticsScopeOptions,
  range?: AnalyticsDateRange,
): PipelineStage[] {
  const match = mergeFilters(
    validBookingFilter(),
    ownerId ? { userId: ownerId } : {},
    rangeFilter("createdAt", range),
    {
      status: "PENDING",
      paymentStatus: { $ne: "PAID" },
      $or: [{ expiresAt: { $gt: now } }, { expiresAt: null }],
    },
  );

  const paymentMatch: MongoFilter = {
    $expr: {
      $and: [
        { $eq: ["$bookingId", "$$bookingId"] },
        // Any PAID capture for this booking excludes it, even if the booking's
        // own paymentStatus is stale. The outer booking match still limits the
        // aggregation to the authenticated passenger's own bookings.
        { $eq: ["$status", "PAID"] },
      ],
    },
  };

  return [
    { $match: match },
    ...bookingScopeStages(scope),
    { $project: { totalAmount: { $ifNull: ["$totalAmount", 0] } } },
    {
      $lookup: {
        from: COLLECTIONS.payments,
        let: { bookingId: "$_id" },
        pipeline: [
          { $match: paymentMatch },
          { $project: { _id: 1 } },
          { $limit: 1 },
        ],
        as: "paidPayments",
      },
    },
    { $match: { paidPayments: { $size: 0 } } },
    {
      $group: {
        _id: null,
        pendingPaymentAmount: { $sum: "$totalAmount" },
        pendingBookingCount: { $sum: 1 },
      },
    },
  ];
}

/**
 * One pass over BDT payments. A PAID payment counts even when appliedAt is
 * missing; the reconciliation buckets are overlapping and must not be summed.
 */
function paymentMetricsPipeline(
  ownerId?: string,
  scope?: AnalyticsScopeOptions,
  range?: AnalyticsDateRange,
): PipelineStage[] {
  const match = mergeFilters(
    bdtCurrencyFilter(),
    ownerId ? { userId: ownerId } : {},
    rangeFilter("createdAt", range),
  );

  return [
    { $match: match },
    ...bookingLinkedScopeStages(scope),
    {
      $project: {
        status: 1,
        amount: { $ifNull: ["$amount", 0] },
        appliedAt: 1,
        capturedAt: 1,
        reviewRequired: 1,
      },
    },
    {
      $group: {
        _id: null,
        grossPaidAmount: {
          $sum: { $cond: [{ $eq: ["$status", "PAID"] }, "$amount", 0] },
        },
        paidPaymentCount: {
          $sum: { $cond: [{ $eq: ["$status", "PAID"] }, 1, 0] },
        },
        failedPaymentAttempts: {
          $sum: { $cond: [{ $eq: ["$status", "FAILED"] }, 1, 0] },
        },
        paidButUnappliedCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$status", "PAID"] },
                  { $eq: [{ $ifNull: ["$appliedAt", null] }, null] },
                ],
              },
              1,
              0,
            ],
          },
        },
        paidButUnappliedAmount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$status", "PAID"] },
                  { $eq: [{ $ifNull: ["$appliedAt", null] }, null] },
                ],
              },
              "$amount",
              0,
            ],
          },
        },
        reviewRequiredCount: {
          $sum: { $cond: [{ $eq: [{ $ifNull: ["$reviewRequired", false] }, true] }, 1, 0] },
        },
        reviewRequiredAmount: {
          $sum: {
            $cond: [
              { $eq: [{ $ifNull: ["$reviewRequired", false] }, true] },
              "$amount",
              0,
            ],
          },
        },
        capturedButNotPaidCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: [{ $ifNull: ["$capturedAt", null] }, null] },
                  { $ne: ["$status", "PAID"] },
                ],
              },
              1,
              0,
            ],
          },
        },
        capturedButNotPaidAmount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: [{ $ifNull: ["$capturedAt", null] }, null] },
                  { $ne: ["$status", "PAID"] },
                ],
              },
              "$amount",
              0,
            ],
          },
        },
      },
    },
  ];
}

function paidPaymentTotalsPipeline(ownerId: string): PipelineStage[] {
  return [
    {
      $match: mergeFilters({ userId: ownerId, status: "PAID" }, bdtCurrencyFilter()),
    },
    { $project: { amount: { $ifNull: ["$amount", 0] } } },
    {
      $group: {
        _id: null,
        paidAmount: { $sum: "$amount" },
        paidPaymentCount: { $sum: 1 },
      },
    },
  ];
}

function refundSummaryPipeline(
  range?: AnalyticsDateRange,
  ownerId?: string,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        ownerId ? { userId: ownerId } : {},
        rangeFilter("createdAt", range),
      ),
    },
    ...bookingLinkedScopeStages(scope),
    { $project: { status: 1, amount: { $ifNull: ["$amount", 0] } } },
    {
      $group: {
        _id: null,
        totalCount: { $sum: 1 },
        processedCount: {
          $sum: { $cond: [{ $eq: ["$status", "PROCESSED"] }, 1, 0] },
        },
        processedAmount: {
          $sum: { $cond: [{ $eq: ["$status", "PROCESSED"] }, "$amount", 0] },
        },
        approvedCount: {
          $sum: { $cond: [{ $eq: ["$status", "APPROVED"] }, 1, 0] },
        },
        approvedLiabilityAmount: {
          $sum: { $cond: [{ $eq: ["$status", "APPROVED"] }, "$amount", 0] },
        },
        pendingCount: {
          $sum: { $cond: [{ $eq: ["$status", "PENDING"] }, 1, 0] },
        },
        rejectedCount: {
          $sum: { $cond: [{ $eq: ["$status", "REJECTED"] }, 1, 0] },
        },
        failedCount: {
          $sum: { $cond: [{ $eq: ["$status", "FAILED"] }, 1, 0] },
        },
      },
    },
  ];
}

function bookingStatusBreakdownPipeline(
  range?: AnalyticsDateRange,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        validBookingFilter(),
        rangeFilter("createdAt", range),
      ),
    },
    ...bookingScopeStages(scope),
    { $project: bookingMetricProjection() },
    {
      $group: {
        _id: "$status",
        bookingCount: { $sum: 1 },
        travellerJourneys: { $sum: "$passengerCount" },
        bookingAmount: { $sum: "$totalAmount" },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        status: "$_id",
        bookingCount: 1,
        travellerJourneys: 1,
        bookingAmount: 1,
      },
    },
  ];
}

function paymentStatusBreakdownPipeline(
  range?: AnalyticsDateRange,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        bdtCurrencyFilter(),
        rangeFilter("createdAt", range),
      ),
    },
    ...bookingLinkedScopeStages(scope),
    { $project: { status: 1, amount: { $ifNull: ["$amount", 0] } } },
    {
      $group: {
        _id: "$status",
        paymentCount: { $sum: 1 },
        paymentAmount: { $sum: "$amount" },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        status: "$_id",
        paymentCount: 1,
        paymentAmount: 1,
      },
    },
  ];
}

function dailyBookingCreationPipeline(
  limit: number,
  range?: AnalyticsDateRange,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        validBookingFilter(),
        rangeFilter("createdAt", range),
      ),
    },
    ...bookingScopeStages(scope),
    { $project: bookingMetricProjection() },
    {
      $group: {
        _id: dateKeyExpression("$createdAt"),
        bookingCount: { $sum: 1 },
        travellerJourneys: { $sum: "$passengerCount" },
        bookingAmount: { $sum: "$totalAmount" },
      },
    },
    ...latestDateBucketTail(limit, [
      "bookingCount",
      "travellerJourneys",
      "bookingAmount",
    ]),
  ];
}

function dailyJourneyDatePipeline(
  limit: number,
  range?: AnalyticsDateRange,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        validBookingFilter(),
        rangeFilter("journeyDate", range),
      ),
    },
    ...bookingScopeStages(scope),
    {
      $project: {
        journeyDate: 1,
        totalAmount: { $ifNull: ["$totalAmount", 0] },
        passengerCount: { $size: { $ifNull: ["$passengerIds", []] } },
      },
    },
    {
      $group: {
        _id: dateKeyExpression("$journeyDate"),
        bookingCount: { $sum: 1 },
        travellerJourneys: { $sum: "$passengerCount" },
        bookingAmount: { $sum: "$totalAmount" },
      },
    },
    ...latestDateBucketTail(limit, [
      "bookingCount",
      "travellerJourneys",
      "bookingAmount",
    ]),
  ];
}

/**
 * Revenue is grouped by capture time (`paidAt`), not booking creation. When a
 * range is supplied, legacy PAID payments without paidAt stay in UNKNOWN so
 * captured money never disappears from the report.
 */
function dailyPaidRevenuePipeline(
  limit: number,
  range?: AnalyticsDateRange,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  let paidAtFilter: MongoFilter = {};
  if (range?.from || range?.to) {
    assertRange(range);
    const window: Record<string, Date> = {};
    if (range.from) window.$gte = range.from;
    if (range.to) window.$lt = range.to;
    paidAtFilter = { $or: [{ paidAt: window }, { paidAt: null }] };
  }

  return [
    {
      $match: mergeFilters(
        { status: "PAID" },
        bdtCurrencyFilter(),
        paidAtFilter,
      ),
    },
    ...bookingLinkedScopeStages(scope),
    { $project: { paidAt: 1, amount: { $ifNull: ["$amount", 0] } } },
    {
      $group: {
        _id: dateKeyExpression("$paidAt"),
        paymentCount: { $sum: 1 },
        paidAmount: { $sum: "$amount" },
      },
    },
    ...latestDateBucketTail(limit, ["paymentCount", "paidAmount"]),
  ];
}

function trainBreakdownPipeline(
  limit: number,
  range?: AnalyticsDateRange,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        validBookingFilter(),
        rangeFilter("journeyDate", range),
      ),
    },
    ...bookingScopeStages(scope),
    { $project: bookingMetricProjection(true) },
    {
      $lookup: {
        from: COLLECTIONS.schedules,
        let: { scheduleId: "$scheduleId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$scheduleId"] } } },
          { $project: { _id: 0, trainId: 1 } },
          { $limit: 1 },
        ],
        as: "schedule",
      },
    },
    { $unwind: { path: "$schedule", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: COLLECTIONS.trains,
        let: { trainId: "$schedule.trainId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$trainId"] } } },
          { $project: { _id: 0, name: 1 } },
          { $limit: 1 },
        ],
        as: "train",
      },
    },
    { $unwind: { path: "$train", preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: "$schedule.trainId",
        name: { $first: "$train.name" },
        bookingCount: { $sum: 1 },
        travellerJourneys: { $sum: "$passengerCount" },
        bookingAmount: { $sum: "$totalAmount" },
      },
    },
    ...topNBreakdownTail(limit, {
      _id: 0,
      trainId: {
        $cond: [{ $eq: ["$_id", null] }, null, { $toString: "$_id" }],
      },
      trainName: { $ifNull: ["$name", UNKNOWN_TRAIN_NAME] },
      bookingCount: 1,
      travellerJourneys: 1,
      bookingAmount: 1,
    }),
  ];
}

function routeBreakdownPipeline(
  limit: number,
  range?: AnalyticsDateRange,
  scope?: AnalyticsScopeOptions,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        validBookingFilter(),
        rangeFilter("journeyDate", range),
      ),
    },
    ...bookingScopeStages(scope),
    { $project: bookingMetricProjection(true) },
    {
      $lookup: {
        from: COLLECTIONS.schedules,
        let: { scheduleId: "$scheduleId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$scheduleId"] } } },
          { $project: { _id: 0, routeId: 1 } },
          { $limit: 1 },
        ],
        as: "schedule",
      },
    },
    { $unwind: { path: "$schedule", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: COLLECTIONS.routes,
        let: { routeId: "$schedule.routeId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$routeId"] } } },
          { $project: { _id: 0, name: 1 } },
          { $limit: 1 },
        ],
        as: "route",
      },
    },
    { $unwind: { path: "$route", preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: "$schedule.routeId",
        name: { $first: "$route.name" },
        bookingCount: { $sum: 1 },
        travellerJourneys: { $sum: "$passengerCount" },
        bookingAmount: { $sum: "$totalAmount" },
      },
    },
    ...topNBreakdownTail(limit, {
      _id: 0,
      routeId: {
        $cond: [{ $eq: ["$_id", null] }, null, { $toString: "$_id" }],
      },
      routeName: { $ifNull: ["$name", UNKNOWN_ROUTE_NAME] },
      bookingCount: 1,
      travellerJourneys: 1,
      bookingAmount: 1,
    }),
  ];
}

function passengerJourneyHistoryPipeline(
  ownerId: string,
  limit: number,
  range?: AnalyticsDateRange,
): PipelineStage[] {
  return [
    {
      $match: mergeFilters(
        { userId: ownerId },
        validBookingFilter(),
        rangeFilter("journeyDate", range),
      ),
    },
    {
      $project: {
        reference: 1,
        scheduleId: 1,
        journeyDate: 1,
        status: 1,
        paymentStatus: 1,
        totalAmount: { $ifNull: ["$totalAmount", 0] },
        createdAt: 1,
        travellerJourneys: { $size: { $ifNull: ["$passengerIds", []] } },
      },
    },
    {
      $lookup: {
        from: COLLECTIONS.schedules,
        let: { scheduleId: "$scheduleId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$scheduleId"] } } },
          { $project: { _id: 0, trainId: 1, routeId: 1 } },
          { $limit: 1 },
        ],
        as: "schedule",
      },
    },
    { $unwind: { path: "$schedule", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: COLLECTIONS.trains,
        let: { trainId: "$schedule.trainId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$trainId"] } } },
          { $project: { _id: 0, name: 1 } },
          { $limit: 1 },
        ],
        as: "train",
      },
    },
    { $unwind: { path: "$train", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: COLLECTIONS.routes,
        let: { routeId: "$schedule.routeId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$routeId"] } } },
          { $project: { _id: 0, name: 1 } },
          { $limit: 1 },
        ],
        as: "route",
      },
    },
    { $unwind: { path: "$route", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        reference: 1,
        journeyDate: 1,
        bookingStatus: "$status",
        paymentStatus: 1,
        travellerJourneys: 1,
        totalAmount: 1,
        trainId: "$schedule.trainId",
        trainName: "$train.name",
        routeId: "$schedule.routeId",
        routeName: "$route.name",
        createdAt: 1,
      },
    },
    { $sort: { journeyDate: -1, createdAt: -1, _id: -1 } },
    { $limit: limit },
  ];
}

function firstRow<T>(rows: T[]): T | undefined {
  return rows[0];
}

function mapDailyBookingPoints(rows: RawDateBucketRow[]): DailyBookingCreationPoint[] {
  return rows.map((row) => ({
    dateKey:
      typeof row.dateKey === "string" && row.dateKey ? row.dateKey : UNKNOWN_DATE_KEY,
    bookingCount: asCount(row.bookingCount),
    travellerJourneys: asCount(row.travellerJourneys),
    bookingAmount: asNumber(row.bookingAmount),
  }));
}

function mapDailyJourneyPoints(rows: RawDateBucketRow[]): DailyJourneyDatePoint[] {
  return rows.map((row) => ({
    dateKey:
      typeof row.dateKey === "string" && row.dateKey ? row.dateKey : UNKNOWN_DATE_KEY,
    bookingCount: asCount(row.bookingCount),
    travellerJourneys: asCount(row.travellerJourneys),
    bookingAmount: asNumber(row.bookingAmount),
  }));
}

function mapDailyRevenuePoints(rows: RawDateBucketRow[]): DailyPaidRevenuePoint[] {
  return rows.map((row) => ({
    dateKey:
      typeof row.dateKey === "string" && row.dateKey ? row.dateKey : UNKNOWN_DATE_KEY,
    paymentCount: asCount(row.paymentCount),
    paidAmount: asNumber(row.paidAmount),
  }));
}

function mapBookingStatusRows(rows: RawRow[]): BookingStatusBreakdownRow[] {
  return rows.map((row) => ({
    status: row.status as BookingStatusBreakdownRow["status"],
    bookingCount: asCount(row.bookingCount),
    travellerJourneys: asCount(row.travellerJourneys),
    bookingAmount: asNumber(row.bookingAmount),
  }));
}

function mapPaymentStatusRows(rows: RawRow[]): PaymentStatusBreakdownRow[] {
  return rows.map((row) => ({
    status: row.status as PaymentStatusBreakdownRow["status"],
    paymentCount: asCount(row.paymentCount),
    paymentAmount: asNumber(row.paymentAmount),
  }));
}

function mapTrainRows(rows: RawBreakdownRow[]): TrainBreakdownRow[] {
  return rows.map((row) => ({
    trainId: asString(row.trainId),
    trainName:
      typeof row.trainName === "string" && row.trainName
        ? row.trainName
        : UNKNOWN_TRAIN_NAME,
    bookingCount: asCount(row.bookingCount),
    travellerJourneys: asCount(row.travellerJourneys),
    bookingAmount: asNumber(row.bookingAmount),
  }));
}

function mapRouteRows(rows: RawBreakdownRow[]): RouteBreakdownRow[] {
  return rows.map((row) => ({
    routeId: asString(row.routeId),
    routeName:
      typeof row.routeName === "string" && row.routeName
        ? row.routeName
        : UNKNOWN_ROUTE_NAME,
    bookingCount: asCount(row.bookingCount),
    travellerJourneys: asCount(row.travellerJourneys),
    bookingAmount: asNumber(row.bookingAmount),
  }));
}

function mapRefundSummary(row: RawRefundSummaryRow | undefined): Omit<RefundSummary, "asOf"> {
  return {
    totalCount: asCount(row?.totalCount),
    processedCount: asCount(row?.processedCount),
    processedAmount: asNumber(row?.processedAmount),
    approvedCount: asCount(row?.approvedCount),
    approvedLiabilityAmount: asNumber(row?.approvedLiabilityAmount),
    pendingCount: asCount(row?.pendingCount),
    rejectedCount: asCount(row?.rejectedCount),
    failedCount: asCount(row?.failedCount),
  };
}

function mapJourneyHistoryRow(
  row: RawJourneyHistoryRow,
  asOf: Date,
): PassengerJourneyHistoryRow {
  const journeyDate = asDate(row.journeyDate);
  const createdAt = asDate(row.createdAt);
  const journeyDateKey = toJourneyDateKey(journeyDate);

  return {
    bookingId: asString(row._id) ?? "",
    reference: typeof row.reference === "string" ? row.reference : "",
    journeyDate,
    journeyDateKey: journeyDateKey || UNKNOWN_DATE_KEY,
    // Deliberately date-based only; COMPLETED never infers a past journey.
    journeyClassification: classifyJourneyDate(journeyDate, asOf),
    bookingStatus: row.bookingStatus as PassengerJourneyHistoryRow["bookingStatus"],
    paymentStatus: row.paymentStatus as PassengerJourneyHistoryRow["paymentStatus"],
    travellerJourneys: asCount(row.travellerJourneys),
    totalAmount: asNumber(row.totalAmount),
    trainId: asString(row.trainId),
    trainName: asString(row.trainName),
    routeId: asString(row.routeId),
    routeName: asString(row.routeName),
    createdAt,
  };
}

export const analyticsRepository = {
  /**
   * Admin snapshot. All amounts are BDT; net = PAID captures - PROCESSED
   * refunds. `range` filters booking/payment/refund createdAt, while the daily
   * revenue series intentionally groups capture time (`paidAt`).
   */
  async getAdminSummary(
    options: AnalyticsAdminOptions = {},
  ): Promise<AdminAnalyticsSummary> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);

    const [bookingRows, pendingRows, paymentRows, refundRows] = await Promise.all([
      BookingModel.aggregate<RawBookingSummaryRow>(
        bookingSummaryPipeline(undefined, options, options.range),
      ),
      BookingModel.aggregate<RawPendingPaymentRow>(
        pendingPaymentPipeline(asOf, undefined, options, options.range),
      ),
      PaymentModel.aggregate<RawPaymentMetricsRow>(
        paymentMetricsPipeline(undefined, options, options.range),
      ),
      RefundModel.aggregate<RawRefundSummaryRow>(
        refundSummaryPipeline(options.range, undefined, options),
      ),
    ]);

    const booking = firstRow(bookingRows);
    const pending = firstRow(pendingRows);
    const payment = firstRow(paymentRows);
    const refund = mapRefundSummary(firstRow(refundRows));
    const grossPaidAmount = asNumber(payment?.grossPaidAmount);

    return {
      asOf,
      totalValidBookings: asCount(booking?.totalValidBookings),
      confirmedBookings: asCount(booking?.confirmedBookings),
      travellerJourneys: asCount(booking?.travellerJourneys),
      grossPaidAmount,
      pendingPaymentAmount: asNumber(pending?.pendingPaymentAmount),
      processedRefundAmount: refund.processedAmount,
      approvedRefundLiability: refund.approvedLiabilityAmount,
      netCollectedAmount: calculateNetCollected(
        grossPaidAmount,
        refund.processedAmount,
      ),
      failedPaymentAttempts: asCount(payment?.failedPaymentAttempts),
      paymentReconciliation: {
        paidButUnappliedCount: asCount(payment?.paidButUnappliedCount),
        paidButUnappliedAmount: asNumber(payment?.paidButUnappliedAmount),
        reviewRequiredCount: asCount(payment?.reviewRequiredCount),
        reviewRequiredAmount: asNumber(payment?.reviewRequiredAmount),
        capturedButNotPaidCount: asCount(payment?.capturedButNotPaidCount),
        capturedButNotPaidAmount: asNumber(payment?.capturedButNotPaidAmount),
        paymentReviewBookingCount: asCount(booking?.paymentReviewBookingCount),
      },
    };
  },

  /**
   * Booking counts/amounts by current status. HOLDING/RECOVERING are excluded.
   * `range` filters booking createdAt.
   */
  async getBookingStatusBreakdown(
    options: AnalyticsRangeOptions = {},
  ): Promise<BookingStatusBreakdown> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const rows = await BookingModel.aggregate<RawRow>(
      bookingStatusBreakdownPipeline(options.range, options),
    );

    return { asOf, rows: mapBookingStatusRows(rows) };
  },

  /**
   * Payment attempt counts/amounts by status for BDT payments. `range` filters
   * payment createdAt.
   */
  async getPaymentStatusBreakdown(
    options: AnalyticsRangeOptions = {},
  ): Promise<PaymentStatusBreakdown> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const rows = await PaymentModel.aggregate<RawRow>(
      paymentStatusBreakdownPipeline(options.range, options),
    );

    return { asOf, rows: mapPaymentStatusRows(rows) };
  },

  /**
   * Daily booking-creation volume in Asia/Dhaka. `range` filters createdAt;
   * output is capped to the latest buckets.
   */
  async getDailyBookingCreationSeries(
    options: AnalyticsSeriesOptions = {},
  ): Promise<DailyBookingCreationSeries> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const limit = resolveLimit(
      options.limit,
      DEFAULT_SERIES_POINTS,
      MAX_SERIES_POINTS,
    );
    const rows = await BookingModel.aggregate<RawDateBucketRow>(
      dailyBookingCreationPipeline(limit, options.range, options),
    );

    return { asOf, points: mapDailyBookingPoints(rows) };
  },

  /**
   * Daily booking volume by journey date. Booking status (including COMPLETED)
   * never drives this grouping or journey history classification.
   */
  async getDailyJourneyDateSeries(
    options: AnalyticsSeriesOptions = {},
  ): Promise<DailyJourneyDateSeries> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const limit = resolveLimit(
      options.limit,
      DEFAULT_SERIES_POINTS,
      MAX_SERIES_POINTS,
    );
    const rows = await BookingModel.aggregate<RawDateBucketRow>(
      dailyJourneyDatePipeline(limit, options.range, options),
    );

    return { asOf, points: mapDailyJourneyPoints(rows) };
  },

  /**
   * Daily PAID BDT revenue grouped by payment.paidAt in Asia/Dhaka. Unapplied
   * captures count. Legacy PAID payments without paidAt use the UNKNOWN bucket.
   */
  async getDailyPaidRevenueSeries(
    options: AnalyticsSeriesOptions = {},
  ): Promise<DailyPaidRevenueSeries> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const limit = resolveLimit(
      options.limit,
      DEFAULT_SERIES_POINTS,
      MAX_SERIES_POINTS,
    );
    const rows = await PaymentModel.aggregate<RawDateBucketRow>(
      dailyPaidRevenuePipeline(limit, options.range, options),
    );

    return { asOf, points: mapDailyRevenuePoints(rows) };
  },

  /**
   * Train-wise booking/traveller-journey totals using current train names.
   * `range` filters journeyDate. Missing schedules or trains remain as an
   * explicit unknown row.
   */
  async getTrainBreakdown(
    options: AnalyticsTopNOptions = {},
  ): Promise<TrainBreakdown> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const limit = resolveLimit(options.limit, DEFAULT_TOP_N, MAX_TOP_N);
    const rows = await BookingModel.aggregate<RawBreakdownRow>(
      trainBreakdownPipeline(limit, options.range, options),
    );

    return { asOf, rows: mapTrainRows(rows) };
  },

  /**
   * Route-wise booking/traveller-journey totals using current route names.
   * `range` filters journeyDate. Missing schedules or routes remain as an
   * explicit unknown row.
   */
  async getRouteBreakdown(
    options: AnalyticsTopNOptions = {},
  ): Promise<RouteBreakdown> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const limit = resolveLimit(options.limit, DEFAULT_TOP_N, MAX_TOP_N);
    const rows = await BookingModel.aggregate<RawBreakdownRow>(
      routeBreakdownPipeline(limit, options.range, options),
    );

    return { asOf, rows: mapRouteRows(rows) };
  },

  /**
   * Refund totals. Only PROCESSED money is actual refunded money; APPROVED is
   * kept separately as an outstanding liability. `range` filters refund
   * createdAt.
   */
  async getRefundSummary(
    options: AnalyticsRangeOptions = {},
  ): Promise<RefundSummary> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const rows = await RefundModel.aggregate<RawRefundSummaryRow>(
      refundSummaryPipeline(options.range, undefined, options),
    );

    return { asOf, ...mapRefundSummary(firstRow(rows)) };
  },

  /**
   * Captured-money reconciliation. Buckets overlap; callers must present them
   * independently instead of adding them into one total.
   */
  async getPaymentReconciliation(
    options: AnalyticsAdminOptions = {},
  ): Promise<PaymentReconciliationResult> {
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);

    const [paymentRows, reviewRows] = await Promise.all([
      PaymentModel.aggregate<RawPaymentMetricsRow>(
        paymentMetricsPipeline(undefined, options, options.range),
      ),
      BookingModel.aggregate<{ count?: unknown }>([
        {
          $match: mergeFilters(
            { status: "PAYMENT_REVIEW" },
            rangeFilter("createdAt", options.range),
          ),
        },
        ...bookingScopeStages(options),
        { $count: "count" },
      ]),
    ]);

    const payment = firstRow(paymentRows);
    return {
      asOf,
      paidButUnappliedCount: asCount(payment?.paidButUnappliedCount),
      paidButUnappliedAmount: asNumber(payment?.paidButUnappliedAmount),
      reviewRequiredCount: asCount(payment?.reviewRequiredCount),
      reviewRequiredAmount: asNumber(payment?.reviewRequiredAmount),
      capturedButNotPaidCount: asCount(payment?.capturedButNotPaidCount),
      capturedButNotPaidAmount: asNumber(payment?.capturedButNotPaidAmount),
      paymentReviewBookingCount: asCount(firstRow(reviewRows)?.count),
    };
  },

  /**
   * Passenger-owned snapshot. `userId` must come from server authentication;
   * every collection is filtered by its own userId field.
   */
  async getPassengerSummary(
    userId: string,
    options: AnalyticsClockOptions = {},
  ): Promise<PassengerAnalyticsSummary> {
    const ownerId = requireOwnerId(userId);
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);

    const [bookingRows, pendingRows, paidRows, refundRows] = await Promise.all([
      BookingModel.aggregate<RawBookingSummaryRow>(bookingSummaryPipeline(ownerId)),
      BookingModel.aggregate<RawPendingPaymentRow>(
        pendingPaymentPipeline(asOf, ownerId),
      ),
      PaymentModel.aggregate<RawPaidPaymentRow>(paidPaymentTotalsPipeline(ownerId)),
      RefundModel.aggregate<RawRefundSummaryRow>(refundSummaryPipeline(undefined, ownerId)),
    ]);

    const booking = firstRow(bookingRows);
    const paid = firstRow(paidRows);
    const refund = mapRefundSummary(firstRow(refundRows));
    const ownPaidAmount = asNumber(paid?.paidAmount);

    return {
      asOf,
      ownBookings: asCount(booking?.totalValidBookings),
      ownTravellerJourneys: asCount(booking?.travellerJourneys),
      ownBookingValue: asNumber(booking?.bookingValue),
      ownPaidAmount: ownPaidAmount,
      ownPendingPayment: asNumber(firstRow(pendingRows)?.pendingPaymentAmount),
      ownProcessedRefunds: refund.processedAmount,
      ownApprovedRefundLiability: refund.approvedLiabilityAmount,
      ownNetSpend: calculateNetCollected(ownPaidAmount, refund.processedAmount),
      ownProcessedRefundCount: refund.processedCount,
      ownApprovedRefundCount: refund.approvedCount,
    };
  },

  /**
   * Bounded own journey history. Ordering and classification use the journey
   * date, never booking status. Only display-safe fields are projected.
   */
  async getPassengerJourneyHistory(
    userId: string,
    options: AnalyticsSeriesOptions = {},
  ): Promise<PassengerJourneyHistory> {
    const ownerId = requireOwnerId(userId);
    await connectToDatabase();
    const asOf = resolveAsOf(options.now);
    const limit = resolveLimit(
      options.limit,
      DEFAULT_HISTORY_LIMIT,
      MAX_HISTORY_LIMIT,
    );

    const rows = await BookingModel.aggregate<RawJourneyHistoryRow>(
      passengerJourneyHistoryPipeline(ownerId, limit + 1, options.range),
    );
    const hasMore = rows.length > limit;

    return {
      asOf,
      rows: rows.slice(0, limit).map((row) => mapJourneyHistoryRow(row, asOf)),
      hasMore,
    };
  },
};
