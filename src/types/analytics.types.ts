import type { BookingStatus } from "@/constants/booking-status";
import type { PaymentStatus } from "@/constants/payment-status";

/**
 * Analytics contracts only. These snapshots intentionally contain the small
 * subset of booking, payment and refund fields the pure helpers need so they
 * can be reused by later queries, aggregation results or tests.
 *
 * All monetary values are BDT amounts. A traveller-journey is one passenger on
 * one booking, not a unique person across bookings.
 */

export type BookingCreationState = "HOLDING" | "RECOVERING" | "COMPLETE";

export type RefundStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "PROCESSED"
  | "FAILED";

/**
 * Journey dates are classified by their Asia/Dhaka calendar day, never by the
 * booking status. `UNKNOWN` means the source date was missing or invalid.
 */
export type JourneyDateClassification =
  | "PAST"
  | "TODAY"
  | "UPCOMING"
  | "UNKNOWN";

export type AnalyticsDate = Date | string;

export interface BookingMetricSnapshot {
  bookingId: string;
  userId: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  /** Missing on legacy bookings. Treated as a completed creation. */
  creationState?: BookingCreationState | null;
  passengerIds?: readonly string[] | null;
  totalAmount: number;
  journeyDate: AnalyticsDate;
  expiresAt?: AnalyticsDate | null;
}

export interface PaymentMetricSnapshot {
  paymentId: string;
  bookingId: string;
  userId: string;
  amount: number;
  status: PaymentStatus;
  /** Null means the captured payment has not been applied to its booking yet. */
  appliedAt?: AnalyticsDate | null;
  /** Gateway evidence that a capture was validated, even if status is not PAID. */
  capturedAt?: AnalyticsDate | null;
  reviewRequired?: boolean | null;
}

export interface RefundMetricSnapshot {
  refundId: string;
  paymentId: string;
  bookingId: string;
  userId: string;
  amount: number;
  status: RefundStatus;
}

/**
 * Operational indicators for captured money that may need manual attention.
 * Buckets can overlap, so their counts and amounts must not be added together.
 */
export interface PaymentReconciliationIndicators {
  paidButUnappliedCount: number;
  paidButUnappliedAmount: number;
  reviewRequiredCount: number;
  reviewRequiredAmount: number;
  capturedButNotPaidCount: number;
  capturedButNotPaidAmount: number;
  paymentReviewBookingCount: number;
}

export interface AdminAnalyticsMetrics {
  /** Bookings whose creation is complete or legacy/missing. */
  totalValidBookings: number;
  /** Valid bookings with status CONFIRMED or COMPLETED. */
  confirmedBookings: number;
  /** Sum of passengers across valid bookings, not unique people. */
  travellerJourneys: number;
  /** Sum of PAID payments, including PAID payments not yet applied. */
  grossPaidAmount: number;
  /** Sum of valid, unexpired PENDING bookings without a PAID payment. */
  pendingPaymentAmount: number;
  /** Sum of refunds that reached PROCESSED. APPROVED is not included. */
  processedRefundAmount: number;
  /** Sum of refunds still APPROVED and awaiting processing. */
  approvedRefundLiability: number;
  /** grossPaidAmount minus processedRefundAmount. */
  netCollectedAmount: number;
  /** Number of payment attempts with status FAILED. */
  failedPaymentAttempts: number;
  paymentReconciliation: PaymentReconciliationIndicators;
}

export interface PassengerAnalyticsMetrics {
  /** Valid bookings owned by the passenger. */
  ownBookings: number;
  /** Sum of passengers across the passenger's valid bookings. */
  ownTravellerJourneys: number;
  /** Sum of totalAmount across the passenger's valid bookings. */
  ownBookingValue: number;
  /** Sum of the passenger's PAID payments, including unapplied captures. */
  ownPaidAmount: number;
  /** Sum of the passenger's valid pending bookings without a PAID payment. */
  ownPendingPayment: number;
  /** Sum of the passenger's refunds that reached PROCESSED. */
  ownProcessedRefunds: number;
  /** Sum of the passenger's refunds still APPROVED and awaiting processing. */
  ownApprovedRefundLiability: number;
  /** ownPaidAmount minus ownProcessedRefunds. */
  ownNetSpend: number;
}

/**
 * Repository result contracts.
 *
 * Every result carries `asOf`, the single server timestamp used for the whole
 * query (including pending-payment expiry). Daily buckets are `YYYY-MM-DD`
 * Asia/Dhaka calendar keys; legacy records without a usable date use the
 * literal `UNKNOWN` bucket. Amounts stay in BDT and are summed by MongoDB.
 */
export interface AnalyticsResultMeta {
  asOf: Date;
}

/** Inclusive start and exclusive end. Both sides may be omitted. */
export interface AnalyticsDateRange {
  from?: Date;
  to?: Date;
}

/** `now` is a server-side clock override for jobs/tests, never a client input. */
export interface AnalyticsClockOptions {
  now?: Date;
}

/**
 * Optional admin scope. Values are validated ObjectId strings coming from the
 * service layer; passenger analytics never accepts these filters.
 */
export interface AnalyticsScopeOptions {
  trainId?: string;
  routeId?: string;
}

export interface AnalyticsAdminOptions extends AnalyticsClockOptions, AnalyticsScopeOptions {
  range?: AnalyticsDateRange;
}

export interface AnalyticsRangeOptions extends AnalyticsClockOptions, AnalyticsScopeOptions {
  range?: AnalyticsDateRange;
}

export interface AnalyticsLimitOptions {
  /** Rows requested. The repository clamps this to a safe maximum. */
  limit?: number;
}

export type AnalyticsSeriesOptions = AnalyticsRangeOptions & AnalyticsLimitOptions;
export type AnalyticsTopNOptions = AnalyticsRangeOptions & AnalyticsLimitOptions;

export interface AdminAnalyticsSummary extends AdminAnalyticsMetrics, AnalyticsResultMeta {}

export interface BookingStatusBreakdownRow {
  status: BookingStatus;
  bookingCount: number;
  travellerJourneys: number;
  bookingAmount: number;
}

export interface BookingStatusBreakdown extends AnalyticsResultMeta {
  rows: BookingStatusBreakdownRow[];
}

export interface PaymentStatusBreakdownRow {
  status: PaymentStatus;
  paymentCount: number;
  paymentAmount: number;
}

export interface PaymentStatusBreakdown extends AnalyticsResultMeta {
  rows: PaymentStatusBreakdownRow[];
}

export interface DailyBookingCreationPoint {
  dateKey: string;
  bookingCount: number;
  travellerJourneys: number;
  bookingAmount: number;
}

export interface DailyBookingCreationSeries extends AnalyticsResultMeta {
  points: DailyBookingCreationPoint[];
}

export interface DailyJourneyDatePoint {
  dateKey: string;
  bookingCount: number;
  travellerJourneys: number;
  bookingAmount: number;
}

export interface DailyJourneyDateSeries extends AnalyticsResultMeta {
  points: DailyJourneyDatePoint[];
}

export interface DailyPaidRevenuePoint {
  dateKey: string;
  paymentCount: number;
  paidAmount: number;
}

export interface DailyPaidRevenueSeries extends AnalyticsResultMeta {
  points: DailyPaidRevenuePoint[];
}

export interface TrainBreakdownRow {
  trainId: string | null;
  trainName: string;
  bookingCount: number;
  travellerJourneys: number;
  bookingAmount: number;
}

export interface TrainBreakdown extends AnalyticsResultMeta {
  rows: TrainBreakdownRow[];
}

export interface RouteBreakdownRow {
  routeId: string | null;
  routeName: string;
  bookingCount: number;
  travellerJourneys: number;
  bookingAmount: number;
}

export interface RouteBreakdown extends AnalyticsResultMeta {
  rows: RouteBreakdownRow[];
}

export interface RefundSummary extends AnalyticsResultMeta {
  totalCount: number;
  processedCount: number;
  processedAmount: number;
  approvedCount: number;
  approvedLiabilityAmount: number;
  pendingCount: number;
  rejectedCount: number;
  failedCount: number;
}

export interface PaymentReconciliationResult
  extends PaymentReconciliationIndicators,
    AnalyticsResultMeta {}

export interface PassengerAnalyticsSummary extends PassengerAnalyticsMetrics, AnalyticsResultMeta {
  ownProcessedRefundCount: number;
  ownApprovedRefundCount: number;
}

export interface PassengerJourneyHistoryRow {
  bookingId: string;
  reference: string;
  journeyDate: AnalyticsDate | null;
  /** Asia/Dhaka calendar key, or `UNKNOWN` when the stored date is missing. */
  journeyDateKey: string;
  /** Based only on the journey date, never on booking status such as COMPLETED. */
  journeyClassification: JourneyDateClassification;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  travellerJourneys: number;
  totalAmount: number;
  trainId: string | null;
  trainName: string | null;
  routeId: string | null;
  routeName: string | null;
  createdAt: AnalyticsDate | null;
}

export interface PassengerJourneyHistory extends AnalyticsResultMeta {
  rows: PassengerJourneyHistoryRow[];
  /** True when more own bookings matched than the bounded page returned. */
  hasMore: boolean;
}

/**
 * Display-safe API contracts. Each response has one top-level `asOf`; nested
 * repository timestamps are removed by the analytics service.
 */
export interface AnalyticsRangeResponse {
  /** Inclusive Asia/Dhaka calendar day, `YYYY-MM-DD`. */
  from: string;
  /** Inclusive Asia/Dhaka calendar day, `YYYY-MM-DD`. */
  to: string;
}

export interface AdminAnalyticsResult {
  asOf: Date;
  /** Present only when the caller supplied an explicit bounded date range. */
  range?: AnalyticsRangeResponse;
  summary: Omit<AdminAnalyticsSummary, "asOf" | "paymentReconciliation">;
  bookingStatusBreakdown: BookingStatusBreakdownRow[];
  paymentStatusBreakdown: PaymentStatusBreakdownRow[];
  dailyBookingCreationSeries: DailyBookingCreationPoint[];
  dailyJourneySeries: DailyJourneyDatePoint[];
  dailyPaidRevenueSeries: DailyPaidRevenuePoint[];
  trainBreakdown: TrainBreakdownRow[];
  routeBreakdown: RouteBreakdownRow[];
  refundSummary: Omit<RefundSummary, "asOf">;
  paymentReconciliation: PaymentReconciliationIndicators;
}

export interface PassengerAnalyticsResult {
  asOf: Date;
  /** Present only when the caller supplied an explicit bounded date range. */
  range?: AnalyticsRangeResponse;
  summary: Omit<PassengerAnalyticsSummary, "asOf">;
  journeyHistory: {
    rows: PassengerJourneyHistoryRow[];
    hasMore: boolean;
  };
}
