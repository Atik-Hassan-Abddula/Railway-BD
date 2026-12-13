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
  /** Valid bookings with status CONFIRMED. */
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
  /** ownPaidAmount minus ownProcessedRefunds. */
  ownNetSpend: number;
}
