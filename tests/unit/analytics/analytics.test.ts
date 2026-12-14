import { describe, expect, it } from "vitest";
import { BOOKING_STATUSES } from "@/constants/booking-status";
import { PAYMENT_STATUSES } from "@/constants/payment-status";
import {
  calculateNetCollected,
  classifyJourneyDate,
  computePaymentReconciliation,
  countConfirmedBookings,
  countFailedPaymentAttempts,
  countTravellerJourneys,
  countValidBookings,
  isPendingPaymentEligible,
  isValidBooking,
  sumApprovedRefundLiability,
  sumGrossCollected,
  sumPendingPaymentAmount,
  sumProcessedRefunds,
} from "@/lib/analytics";
import type {
  BookingMetricSnapshot,
  PaymentMetricSnapshot,
  RefundMetricSnapshot,
  RefundStatus,
} from "@/types/analytics.types";

/** 12:00 Asia/Dhaka on 15 January 2030. */
const NOW = new Date("2030-01-15T06:00:00.000Z");

function booking(
  overrides: Partial<BookingMetricSnapshot> = {},
): BookingMetricSnapshot {
  return {
    bookingId: "booking-1",
    userId: "user-1",
    status: "PENDING",
    paymentStatus: "PENDING",
    creationState: "COMPLETE",
    passengerIds: ["passenger-1", "passenger-2"],
    totalAmount: 1000,
    journeyDate: "2030-01-20",
    expiresAt: "2030-01-16T06:00:00.000Z",
    ...overrides,
  };
}

function payment(
  overrides: Partial<PaymentMetricSnapshot> = {},
): PaymentMetricSnapshot {
  return {
    paymentId: "payment-1",
    bookingId: "booking-1",
    userId: "user-1",
    amount: 1000,
    status: "PAID",
    appliedAt: "2030-01-15T05:00:00.000Z",
    capturedAt: "2030-01-15T04:59:00.000Z",
    reviewRequired: false,
    ...overrides,
  };
}

function refund(
  overrides: Partial<RefundMetricSnapshot> = {},
): RefundMetricSnapshot {
  return {
    refundId: "refund-1",
    paymentId: "payment-1",
    bookingId: "booking-1",
    userId: "user-1",
    amount: 250,
    status: "PROCESSED",
    ...overrides,
  };
}

describe("isValidBooking", () => {
  it("treats a missing legacy creationState as a completed creation", () => {
    expect(isValidBooking({ creationState: undefined })).toBe(true);
    expect(isValidBooking({ creationState: null })).toBe(true);
  });

  it("accepts COMPLETE and rejects interrupted creations", () => {
    expect(isValidBooking({ creationState: "COMPLETE" })).toBe(true);
    expect(isValidBooking({ creationState: "HOLDING" })).toBe(false);
    expect(isValidBooking({ creationState: "RECOVERING" })).toBe(false);
  });

  it.each(Object.values(BOOKING_STATUSES))(
    "does not use booking status %s to decide creation validity",
    (status) => {
      expect(isValidBooking(booking({ status }))).toBe(true);
    },
  );
});

describe("booking counts", () => {
  it("counts only valid bookings and deduplicates joined rows", () => {
    const bookings = [
      booking({ bookingId: "valid-1" }),
      booking({ bookingId: "valid-1", passengerIds: ["passenger-1"] }),
      booking({ bookingId: "holding", creationState: "HOLDING" }),
      booking({ bookingId: "recovering", creationState: "RECOVERING" }),
      booking({ bookingId: "legacy", creationState: undefined }),
    ];

    expect(countValidBookings(bookings)).toBe(2);
  });

  it.each(Object.values(BOOKING_STATUSES))(
    "counts %s as confirmed only for CONFIRMED or COMPLETED",
    (status) => {
      expect(countConfirmedBookings([booking({ status })])).toBe(
        status === "CONFIRMED" || status === "COMPLETED" ? 1 : 0,
      );
    },
  );

  it("counts a COMPLETED booking without using it to infer journey history", () => {
    const completed = booking({
      status: "COMPLETED",
      journeyDate: "2030-01-20",
    });

    expect(countConfirmedBookings([completed])).toBe(1);
    expect(classifyJourneyDate(completed.journeyDate, NOW)).toBe("UPCOMING");
  });

  it("never counts a confirmed-status booking whose creation did not complete", () => {
    expect(
      countConfirmedBookings([
        booking({ status: "CONFIRMED", creationState: "HOLDING" }),
      ]),
    ).toBe(0);
    expect(
      countConfirmedBookings([
        booking({ status: "COMPLETED", creationState: "RECOVERING" }),
      ]),
    ).toBe(0);
  });

  it("counts traveller-journeys per passenger, not unique people", () => {
    const bookings = [
      booking({
        bookingId: "booking-1",
        passengerIds: ["shared-passenger", "passenger-2"],
      }),
      booking({
        bookingId: "booking-2",
        passengerIds: ["shared-passenger"],
      }),
      booking({ bookingId: "booking-3", passengerIds: [] }),
      booking({
        bookingId: "holding",
        creationState: "HOLDING",
        passengerIds: ["passenger-1", "passenger-2"],
      }),
    ];

    expect(countTravellerJourneys(bookings)).toBe(3);
  });

  it("counts an empty valid booking as zero traveller-journeys", () => {
    expect(
      countTravellerJourneys([booking({ passengerIds: undefined })]),
    ).toBe(0);
  });
});

describe("gross collected", () => {
  it.each(Object.values(PAYMENT_STATUSES))(
    "counts %s only when status is PAID",
    (status) => {
      expect(sumGrossCollected([payment({ status, amount: 275 })])).toBe(
        status === "PAID" ? 275 : 0,
      );
    },
  );

  it("counts a PAID payment even when it has not been applied", () => {
    expect(
      sumGrossCollected([
        payment({ status: "PAID", appliedAt: null, capturedAt: null }),
      ]),
    ).toBe(1000);
  });

  it("uses the captured payment amount, not the booking total", () => {
    expect(
      sumGrossCollected([payment({ amount: 1250 })]),
    ).toBe(1250);
  });

  it("does not count duplicate rows for the same payment id", () => {
    expect(
      sumGrossCollected([
        payment({ paymentId: "payment-1", amount: 1000 }),
        payment({ paymentId: "payment-1", amount: 1000 }),
        payment({ paymentId: "payment-2", amount: 400 }),
      ]),
    ).toBe(1400);
  });

  it("counts each distinct PAID payment", () => {
    expect(
      sumGrossCollected([
        payment({ paymentId: "payment-1", amount: 500 }),
        payment({ paymentId: "payment-2", amount: 700 }),
      ]),
    ).toBe(1200);
  });
});

describe("refunds", () => {
  const refundStatuses: readonly RefundStatus[] = [
    "PENDING",
    "APPROVED",
    "REJECTED",
    "PROCESSED",
    "FAILED",
  ];

  it.each(refundStatuses)(
    "counts %s as processed only for PROCESSED",
    (status) => {
      expect(sumProcessedRefunds([refund({ status, amount: 300 })])).toBe(
        status === "PROCESSED" ? 300 : 0,
      );
    },
  );

  it.each(refundStatuses)(
    "counts %s as liability only for APPROVED",
    (status) => {
      expect(sumApprovedRefundLiability([refund({ status, amount: 300 })])).toBe(
        status === "APPROVED" ? 300 : 0,
      );
    },
  );

  it("never treats an APPROVED refund as processed", () => {
    const approved = refund({ status: "APPROVED", amount: 400 });
    const processed = refund({
      refundId: "refund-2",
      status: "PROCESSED",
      amount: 150,
    });

    expect(sumProcessedRefunds([approved, processed])).toBe(150);
    expect(sumApprovedRefundLiability([approved, processed])).toBe(400);
  });

  it("deduplicates joined refund rows", () => {
    expect(
      sumProcessedRefunds([
        refund({ refundId: "refund-1", amount: 100 }),
        refund({ refundId: "refund-1", amount: 100 }),
      ]),
    ).toBe(100);
  });

  it("deduplicates approved liabilities without merging distinct refunds", () => {
    expect(
      sumApprovedRefundLiability([
        refund({ refundId: "refund-1", status: "APPROVED", amount: 100 }),
        refund({ refundId: "refund-1", status: "APPROVED", amount: 100 }),
        refund({ refundId: "refund-2", status: "APPROVED", amount: 250 }),
      ]),
    ).toBe(350);
  });
});

describe("net collected", () => {
  it("subtracts processed refunds from captured money", () => {
    expect(calculateNetCollected(1000, 250)).toBe(750);
  });

  it("leaves approved refund liability out of net collected", () => {
    const gross = sumGrossCollected([payment({ amount: 1000 })]);
    const processed = sumProcessedRefunds([
      refund({ status: "PROCESSED", amount: 100 }),
      refund({
        refundId: "refund-2",
        status: "APPROVED",
        amount: 400,
      }),
    ]);

    expect(calculateNetCollected(gross, processed)).toBe(900);
  });

  it("does not hide mismatched data by clamping", () => {
    expect(calculateNetCollected(100, 250)).toBe(-150);
  });
});

describe("pending payment eligibility", () => {
  it.each(Object.values(BOOKING_STATUSES))(
    "is eligible for %s only when status is PENDING",
    (status) => {
      expect(isPendingPaymentEligible(booking({ status }), new Set(), NOW)).toBe(
        status === "PENDING",
      );
    },
  );

  it("requires a completed creation and a non-PAID booking payment status", () => {
    expect(
      isPendingPaymentEligible(
        booking({ creationState: "HOLDING" }),
        new Set(),
        NOW,
      ),
    ).toBe(false);
    expect(
      isPendingPaymentEligible(
        booking({ paymentStatus: "PAID" }),
        new Set(),
        NOW,
      ),
    ).toBe(false);
  });

  it("excludes a PENDING booking if a PAID payment exists", () => {
    expect(
      isPendingPaymentEligible(
        booking({ paymentStatus: "PENDING" }),
        new Set(["booking-1"]),
        NOW,
      ),
    ).toBe(false);
  });

  it("excludes expired bookings and accepts a missing expiry", () => {
    expect(
      isPendingPaymentEligible(
        booking({ expiresAt: "2030-01-15T05:59:59.999Z" }),
        new Set(),
        NOW,
      ),
    ).toBe(false);
    expect(
      isPendingPaymentEligible(
        booking({ expiresAt: NOW.toISOString() }),
        new Set(),
        NOW,
      ),
    ).toBe(false);
    expect(
      isPendingPaymentEligible(
        booking({ expiresAt: "2030-01-15T06:00:00.001Z" }),
        new Set(),
        NOW,
      ),
    ).toBe(true);
    expect(
      isPendingPaymentEligible(
        booking({ expiresAt: null }),
        new Set(),
        NOW,
      ),
    ).toBe(true);
  });

  it("sums only pending-eligible bookings and deduplicates rows", () => {
    const bookings = [
      booking({ bookingId: "pending-1", totalAmount: 1000 }),
      booking({
        bookingId: "pending-1",
        totalAmount: 1000,
        passengerIds: ["passenger-1"],
      }),
      booking({
        bookingId: "review",
        status: "PAYMENT_REVIEW",
        totalAmount: 700,
      }),
      booking({
        bookingId: "already-paid",
        paymentStatus: "PENDING",
        totalAmount: 600,
      }),
      booking({
        bookingId: "expired",
        expiresAt: "2030-01-14T06:00:00.000Z",
        totalAmount: 500,
      }),
      booking({ bookingId: "pending-2", totalAmount: 250 }),
    ];

    expect(
      sumPendingPaymentAmount(
        bookings,
        new Set(["already-paid"]),
        NOW,
      ),
    ).toBe(1250);
  });

  it("uses booking totals rather than payment amounts", () => {
    expect(
      sumPendingPaymentAmount([booking({ totalAmount: 1800 })], new Set(), NOW),
    ).toBe(1800);
  });
});

describe("failed payment attempts", () => {
  it.each(Object.values(PAYMENT_STATUSES))(
    "counts %s only for FAILED",
    (status) => {
      expect(countFailedPaymentAttempts([payment({ status })])).toBe(
        status === "FAILED" ? 1 : 0,
      );
    },
  );

  it("deduplicates repeated rows for one payment attempt", () => {
    expect(
      countFailedPaymentAttempts([
        payment({ paymentId: "payment-1", status: "FAILED" }),
        payment({ paymentId: "payment-1", status: "FAILED" }),
        payment({ paymentId: "payment-2", status: "FAILED" }),
      ]),
    ).toBe(2);
  });
});

describe("journey date classification", () => {
  it("classifies past, today and upcoming Dhaka dates", () => {
    expect(classifyJourneyDate("2030-01-14", NOW)).toBe("PAST");
    expect(classifyJourneyDate("2030-01-15", NOW)).toBe("TODAY");
    expect(classifyJourneyDate("2030-01-16", NOW)).toBe("UPCOMING");
  });

  it("handles the Asia/Dhaka midnight boundary", () => {
    // 2030-01-14T18:00Z is 2030-01-15 00:00 in Dhaka.
    expect(
      classifyJourneyDate(
        "2030-01-15",
        new Date("2030-01-14T18:30:00.000Z"),
      ),
    ).toBe("TODAY");
    expect(
      classifyJourneyDate(
        "2030-01-15",
        new Date("2030-01-15T17:59:59.999Z"),
      ),
    ).toBe("TODAY");
    expect(
      classifyJourneyDate(
        "2030-01-15",
        new Date("2030-01-15T18:00:00.000Z"),
      ),
    ).toBe("PAST");
  });

  it("uses the date rather than booking status", () => {
    const completedFuture = booking({
      status: "COMPLETED",
      journeyDate: "2030-01-20",
    });
    const confirmedPast = booking({
      status: "CONFIRMED",
      journeyDate: "2030-01-10",
    });

    expect(classifyJourneyDate(completedFuture.journeyDate, NOW)).toBe(
      "UPCOMING",
    );
    expect(classifyJourneyDate(confirmedPast.journeyDate, NOW)).toBe("PAST");
  });

  it("returns UNKNOWN for missing, invalid or unusable dates", () => {
    expect(classifyJourneyDate(null, NOW)).toBe("UNKNOWN");
    expect(classifyJourneyDate(undefined, NOW)).toBe("UNKNOWN");
    expect(classifyJourneyDate("", NOW)).toBe("UNKNOWN");
    expect(classifyJourneyDate("not-a-date", NOW)).toBe("UNKNOWN");
    expect(classifyJourneyDate("2030-01-15", new Date("invalid"))).toBe(
      "UNKNOWN",
    );
  });
});

describe("payment reconciliation indicators", () => {
  it("reports captured money that has not been applied", () => {
    const result = computePaymentReconciliation([
      payment({
        status: "PAID",
        appliedAt: null,
        amount: 900,
        reviewRequired: true,
      }),
      payment({
        paymentId: "payment-2",
        status: "PAID",
        appliedAt: "2030-01-15T05:00:00.000Z",
        amount: 600,
      }),
    ]);

    expect(result).toMatchObject({
      paidButUnappliedCount: 1,
      paidButUnappliedAmount: 900,
      reviewRequiredCount: 1,
      reviewRequiredAmount: 900,
    });
  });

  it("reports gateway capture evidence that never became PAID", () => {
    const result = computePaymentReconciliation([
      payment({
        status: "INITIATED",
        appliedAt: null,
        capturedAt: "2030-01-15T05:00:00.000Z",
        reviewRequired: true,
        amount: 450,
      }),
      payment({
        paymentId: "payment-2",
        status: "FAILED",
        appliedAt: null,
        capturedAt: null,
        amount: 300,
      }),
    ]);

    expect(result).toMatchObject({
      capturedButNotPaidCount: 1,
      capturedButNotPaidAmount: 450,
      reviewRequiredCount: 1,
      reviewRequiredAmount: 450,
      paidButUnappliedCount: 0,
    });
  });

  it("counts PAYMENT_REVIEW bookings separately from payment rows", () => {
    const result = computePaymentReconciliation(
      [],
      [
        booking({ bookingId: "review-1", status: "PAYMENT_REVIEW" }),
        booking({ bookingId: "review-1", status: "PAYMENT_REVIEW" }),
        booking({ bookingId: "pending-1", status: "PENDING" }),
      ],
    );

    expect(result.paymentReviewBookingCount).toBe(1);
  });

  it("deduplicates payment rows before reporting indicators", () => {
    const duplicate = payment({ status: "PAID", appliedAt: null, amount: 700 });
    const result = computePaymentReconciliation([duplicate, duplicate]);

    expect(result.paidButUnappliedCount).toBe(1);
    expect(result.paidButUnappliedAmount).toBe(700);
  });
});
