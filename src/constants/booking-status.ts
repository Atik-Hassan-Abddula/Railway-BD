export const BOOKING_STATUSES = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
  COMPLETED: "COMPLETED",
  REFUNDED: "REFUNDED",
  /**
   * A captured payment could not be applied (typically because the hold
   * expired first). The booking is parked here for manual reconciliation and
   * its seats must not be released automatically.
   */
  PAYMENT_REVIEW: "PAYMENT_REVIEW",
} as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[keyof typeof BOOKING_STATUSES];

export const BOOKING_STATUS_VALUES = Object.values(BOOKING_STATUSES) as [
  BookingStatus,
  ...BookingStatus[],
];

export const FINAL_BOOKING_STATUSES: readonly BookingStatus[] = [
  BOOKING_STATUSES.CANCELLED,
  BOOKING_STATUSES.EXPIRED,
  BOOKING_STATUSES.COMPLETED,
  BOOKING_STATUSES.REFUNDED,
];
