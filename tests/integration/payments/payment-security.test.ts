import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  bookingFindByIdMock,
  bookingFindByIdForUserMock,
  reservationsMock,
  confirmIfPendingMock,
  confirmSeatsMock,
  paymentFindByTranMock,
  paymentFindByValIdMock,
  paymentFindByIdMock,
  paymentCreateMock,
  paymentUpdateMock,
  markPaidMock,
  updateIfNotPaidMock,
  reusableMock,
  validateMock,
  initiateMock,
  appBaseUrlMock,
  loggerErrorMock,
  loggerWarnMock,
  incrementAttemptsMock,
  markAppliedMock,
  recordErrorMock,
  findPaidByBookingMock,
  markReviewMock,
  captureEvidenceMock,
  findUnappliedPaidMock,
  transitionBookingMock,
} = vi.hoisted(() => ({
  bookingFindByIdMock: vi.fn(),
  bookingFindByIdForUserMock: vi.fn(),
  reservationsMock: vi.fn(),
  confirmIfPendingMock: vi.fn(),
  confirmSeatsMock: vi.fn(),
  paymentFindByTranMock: vi.fn(),
  paymentFindByValIdMock: vi.fn(),
  paymentFindByIdMock: vi.fn(),
  paymentCreateMock: vi.fn(),
  paymentUpdateMock: vi.fn(),
  markPaidMock: vi.fn(),
  updateIfNotPaidMock: vi.fn(),
  reusableMock: vi.fn(),
  validateMock: vi.fn(),
  initiateMock: vi.fn(),
  appBaseUrlMock: vi.fn(),
  loggerErrorMock: vi.fn(),
  loggerWarnMock: vi.fn(),
  incrementAttemptsMock: vi.fn(),
  markAppliedMock: vi.fn(),
  recordErrorMock: vi.fn(),
  findPaidByBookingMock: vi.fn(),
  markReviewMock: vi.fn(),
  captureEvidenceMock: vi.fn(),
  findUnappliedPaidMock: vi.fn(),
  transitionBookingMock: vi.fn(),
}));

vi.mock("@/config/env", () => ({ getAppBaseUrl: appBaseUrlMock }));

vi.mock("@/lib/logger", () => ({
  logger: { error: loggerErrorMock, warn: loggerWarnMock },
}));

vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    findById: bookingFindByIdMock,
    findByIdForUser: bookingFindByIdForUserMock,
    findSeatReservationsByIds: reservationsMock,
    confirmIfPending: confirmIfPendingMock,
    confirmSeatReservations: confirmSeatsMock,
    transitionStatus: transitionBookingMock,
  },
}));

vi.mock("@/repositories/payment.repository", () => ({
  paymentRepository: {
    findByTransactionId: paymentFindByTranMock,
    findByValId: paymentFindByValIdMock,
    findById: paymentFindByIdMock,
    create: paymentCreateMock,
    updateById: paymentUpdateMock,
    markPaidIfNotPaid: markPaidMock,
    updateIfNotPaid: updateIfNotPaidMock,
    findReusableInitiated: reusableMock,
    incrementApplyAttempts: incrementAttemptsMock,
    markAppliedIfPaid: markAppliedMock,
    recordApplyError: recordErrorMock,
    findPaidByBookingId: findPaidByBookingMock,
    markReviewRequired: markReviewMock,
    recordCaptureEvidence: captureEvidenceMock,
    findUnappliedPaid: findUnappliedPaidMock,
  },
}));

vi.mock("@/services/sslcommerz.service", () => ({
  sslCommerzService: {
    validateTransaction: validateMock,
    initiateTransaction: initiateMock,
  },
}));

import { BadRequestError, ConflictError, NotFoundError } from "@/lib/api-error";
import { paymentService } from "@/services/payment.service";
import { ROLES } from "@/config/roles.config";
import type { CurrentUser } from "@/lib/session";

const passenger: CurrentUser = {
  id: "user-a",
  email: "a@example.com",
  name: "A",
  role: ROLES.PASSENGER,
  emailVerified: true,
};

const future = () => new Date(Date.now() + 10 * 60_000);
const past = () => new Date(Date.now() - 60_000);

function makePayment(overrides: Record<string, unknown> = {}) {
  return {
    _id: "payment-1",
    transactionId: "tran-1",
    amount: 500,
    status: "INITIATED",
    bookingId: "booking-1",
    valId: null,
    ...overrides,
  };
}

function makeBooking(overrides: Record<string, unknown> = {}) {
  return {
    _id: "booking-1",
    status: "PENDING",
    paymentStatus: "PENDING",
    expiresAt: future(),
    seatReservationIds: ["res-1"],
    totalAmount: 500,
    contactPhone: "01712345678",
    contactName: "A",
    contactEmail: "a@example.com",
    passengerIds: ["passenger-1"],
    ...overrides,
  };
}

const validation = {
  status: "VALID",
  tran_id: "tran-1",
  amount: "500",
  currency: "BDT",
};

let seatsConfirmed = false;

beforeEach(() => {
  vi.resetAllMocks();
  seatsConfirmed = false;

  appBaseUrlMock.mockReturnValue("http://localhost:3000");
  paymentFindByTranMock.mockResolvedValue(makePayment());
  paymentFindByValIdMock.mockResolvedValue(null);
  paymentFindByIdMock.mockResolvedValue(makePayment());
  paymentCreateMock.mockResolvedValue({ _id: "payment-new" });
  paymentUpdateMock.mockResolvedValue({});
  reusableMock.mockResolvedValue(null);
  validateMock.mockResolvedValue(validation);
  initiateMock.mockResolvedValue({ gatewayPageUrl: "https://sandbox.example/pay" });
  incrementAttemptsMock.mockResolvedValue({});
  markAppliedMock.mockImplementation(async () =>
    makePayment({ status: "PAID", appliedAt: new Date() }),
  );
  recordErrorMock.mockResolvedValue({});
  findPaidByBookingMock.mockResolvedValue(null);
  markReviewMock.mockResolvedValue({});
  captureEvidenceMock.mockResolvedValue({});
  findUnappliedPaidMock.mockResolvedValue([]);
  transitionBookingMock.mockResolvedValue(makeBooking({ status: "PAYMENT_REVIEW" }));

  bookingFindByIdMock.mockResolvedValue(makeBooking());
  bookingFindByIdForUserMock.mockResolvedValue(makeBooking());
  reservationsMock.mockImplementation(async () => [
    { _id: "res-1", status: seatsConfirmed ? "CONFIRMED" : "HELD", expiresAt: future() },
  ]);
  markPaidMock.mockResolvedValue(makePayment({ status: "PAID" }));
  confirmIfPendingMock.mockResolvedValue(makeBooking({ status: "CONFIRMED" }));
  confirmSeatsMock.mockImplementation(async () => {
    seatsConfirmed = true;
    return { modifiedCount: 1 };
  });
});

describe("payment initiation", () => {
  it("requires ownership of the booking", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(null);
    await expect(
      paymentService.initiate(passenger, { bookingId: "64b7f0c2a1b2c3d4e5f60718" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(initiateMock).not.toHaveBeenCalled();
  });

  it("rejects an expired booking", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(makeBooking({ expiresAt: past() }));
    await expect(
      paymentService.initiate(passenger, { bookingId: "64b7f0c2a1b2c3d4e5f60718" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rejects an already-paid booking", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(makeBooking({ paymentStatus: "PAID" }));
    await expect(
      paymentService.initiate(passenger, { bookingId: "64b7f0c2a1b2c3d4e5f60718" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("starts a gateway session for a valid own booking", async () => {
    const result = await paymentService.initiate(passenger, {
      bookingId: "64b7f0c2a1b2c3d4e5f60718",
    });
    expect(result.gatewayPageUrl).toBe("https://sandbox.example/pay");
    expect(initiateMock).toHaveBeenCalledTimes(1);
  });

  it("marks the payment failed when the gateway cannot be reached", async () => {
    initiateMock.mockRejectedValue(new Error("gateway down"));
    await expect(
      paymentService.initiate(passenger, { bookingId: "64b7f0c2a1b2c3d4e5f60718" }),
    ).rejects.toThrow();
    expect(paymentUpdateMock).toHaveBeenCalledWith("payment-new", { status: "FAILED" });
  });
});

describe("payment initiation with an existing PAID payment (H4)", () => {
  const bookingId = "64b7f0c2a1b2c3d4e5f60718";

  it("blocks a new session when a PAID payment is already applied", async () => {
    findPaidByBookingMock.mockResolvedValue(
      makePayment({ status: "PAID", appliedAt: new Date() }),
    );
    paymentFindByIdMock.mockResolvedValue(
      makePayment({ status: "PAID", appliedAt: new Date() }),
    );

    await expect(paymentService.initiate(passenger, { bookingId })).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(initiateMock).not.toHaveBeenCalled();
    expect(paymentCreateMock).not.toHaveBeenCalled();
  });

  it("reconciles a PAID but unapplied payment and still blocks a new session", async () => {
    findPaidByBookingMock.mockResolvedValue(makePayment({ status: "PAID" }));
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));

    await expect(paymentService.initiate(passenger, { bookingId })).rejects.toBeInstanceOf(
      ConflictError,
    );

    expect(confirmIfPendingMock).toHaveBeenCalledTimes(1);
    expect(initiateMock).not.toHaveBeenCalled();
    expect(paymentCreateMock).not.toHaveBeenCalled();
  });

  it("parks a PAID but unappliable payment for review instead of charging again", async () => {
    findPaidByBookingMock.mockResolvedValue(makePayment({ status: "PAID" }));
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));
    confirmIfPendingMock.mockResolvedValue(null);
    bookingFindByIdMock.mockResolvedValue(makeBooking()); // reload still PENDING

    await expect(paymentService.initiate(passenger, { bookingId })).rejects.toThrow(
      /manual review/i,
    );

    expect(markReviewMock).toHaveBeenCalled();
    expect(initiateMock).not.toHaveBeenCalled();
    expect(paymentCreateMock).not.toHaveBeenCalled();
  });

  it("reuses a recent INITIATED session instead of creating another", async () => {
    findPaidByBookingMock.mockResolvedValue(null);
    reusableMock.mockResolvedValue({
      _id: "payment-reuse",
      transactionId: "tran-reuse",
      gatewayPageUrl: "https://sandbox.example/reuse",
    });

    const result = await paymentService.initiate(passenger, { bookingId });

    expect(result).toMatchObject({
      paymentId: "payment-reuse",
      transactionId: "tran-reuse",
      gatewayPageUrl: "https://sandbox.example/reuse",
    });
    expect(initiateMock).not.toHaveBeenCalled();
    expect(paymentCreateMock).not.toHaveBeenCalled();
  });

  it("allows a new session when the previous payment FAILED", async () => {
    findPaidByBookingMock.mockResolvedValue(null);
    reusableMock.mockResolvedValue(null);

    const result = await paymentService.initiate(passenger, { bookingId });

    expect(result.gatewayPageUrl).toBe("https://sandbox.example/pay");
    expect(paymentCreateMock).toHaveBeenCalledTimes(1);
    expect(initiateMock).toHaveBeenCalledTimes(1);
  });
});

describe("payment callback security", () => {
  it("is idempotent for an already-paid payment", async () => {
    paymentFindByTranMock.mockResolvedValue(makePayment({ status: "PAID", valId: "val-1" }));
    paymentFindByIdMock.mockResolvedValue(
      makePayment({ status: "PAID", valId: "val-1", appliedAt: new Date() }),
    );

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });
    expect(result).toMatchObject({ status: "PAID" });
    expect(validateMock).not.toHaveBeenCalled();
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(confirmSeatsMock).not.toHaveBeenCalled();
  });

  it("rejects a different validation id for an already-paid payment", async () => {
    paymentFindByTranMock.mockResolvedValue(makePayment({ status: "PAID", valId: "val-1" }));
    await expect(
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-2" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("rejects a callback without a validation id", async () => {
    await expect(paymentService.handleSuccess({ tran_id: "tran-1" })).rejects.toBeInstanceOf(
      BadRequestError,
    );
    expect(validateMock).not.toHaveBeenCalled();
  });

  it("rejects an unvalidated transaction", async () => {
    validateMock.mockResolvedValue({ ...validation, status: "INVALID_TRANSACTION" });
    await expect(
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("binds the validation to the original tran_id", async () => {
    validateMock.mockResolvedValue({ ...validation, tran_id: "tran-other" });
    await expect(
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rejects an amount mismatch", async () => {
    validateMock.mockResolvedValue({ ...validation, amount: "499" });
    await expect(
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rejects a non-BDT currency", async () => {
    validateMock.mockResolvedValue({ ...validation, currency: "USD" });
    await expect(
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rejects a replayed validation id used by another payment", async () => {
    paymentFindByValIdMock.mockResolvedValue({ _id: "payment-2" });
    await expect(
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("records a captured payment for a cancelled booking without confirming it", async () => {
    bookingFindByIdMock.mockResolvedValue(makeBooking({ status: "CANCELLED" }));
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID", reviewRequired: true }));

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(markPaidMock).toHaveBeenCalledTimes(1);
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(markReviewMock).toHaveBeenCalled();
  });

  it("records a captured payment for an expired booking without confirming it", async () => {
    bookingFindByIdMock.mockResolvedValue(makeBooking({ expiresAt: past() }));
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID", reviewRequired: true }));

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(markReviewMock).toHaveBeenCalled();
    expect(transitionBookingMock).toHaveBeenCalledWith(
      "booking-1",
      ["PENDING", "EXPIRED"],
      { $set: { status: "PAYMENT_REVIEW" } },
    );
  });

  it("records a captured payment when the seat hold expired", async () => {
    reservationsMock.mockResolvedValue([
      { _id: "res-1", status: "HELD", expiresAt: past() },
    ]);
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID", reviewRequired: true }));

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(markReviewMock).toHaveBeenCalled();
  });

  it("records a captured payment when the booking has no seat holds", async () => {
    bookingFindByIdMock.mockResolvedValue(makeBooking({ seatReservationIds: [] }));
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID", reviewRequired: true }));

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(markReviewMock).toHaveBeenCalled();
  });

  it("rejects when the payment was claimed concurrently", async () => {
    markPaidMock.mockResolvedValue(null);
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "INITIATED" }));
    await expect(
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("keeps the payment PAID and unapplied when the booking cannot be confirmed", async () => {
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));
    confirmIfPendingMock.mockResolvedValue(null);
    bookingFindByIdMock.mockResolvedValue(makeBooking()); // still PENDING

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(recordErrorMock).toHaveBeenCalled();
    // A transient failure stays queued for reconciliation instead of being
    // parked permanently on the first attempt.
    expect(markReviewMock).not.toHaveBeenCalled();
  });

  it("confirms the booking and its seats for a valid callback", async () => {
    paymentFindByIdMock
      .mockResolvedValueOnce(makePayment({ status: "PAID" }))
      .mockResolvedValue(makePayment({ status: "PAID", appliedAt: new Date() }));

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(markPaidMock).toHaveBeenCalledTimes(1);
    expect(confirmIfPendingMock).toHaveBeenCalledWith("booking-1", expect.any(Date));
    expect(confirmSeatsMock).toHaveBeenCalledWith(["res-1"], expect.any(Date));
    expect(markAppliedMock).toHaveBeenCalledTimes(1);
  });

  it("cannot overwrite a PAID payment from the failure callback", async () => {
    paymentFindByTranMock.mockResolvedValue(makePayment({ status: "PAID" }));
    updateIfNotPaidMock.mockResolvedValue(null);
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));

    const result = await paymentService.handleFailure({ tran_id: "tran-1" });
    expect(result).toMatchObject({ status: "PAID" });
  });
});

describe("payment application recovery", () => {
  const paidPayment = () => makePayment({ status: "PAID" });

  beforeEach(() => {
    paymentFindByIdMock.mockResolvedValue(paidPayment());
  });

  it("marks a PAID payment as applied after booking and seats are verified", async () => {
    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("APPLIED");
    expect(incrementAttemptsMock).toHaveBeenCalledWith("payment-1");
    expect(markAppliedMock).toHaveBeenCalledTimes(1);
  });

  it("stays unapplied when booking confirmation fails", async () => {
    confirmIfPendingMock.mockResolvedValue(null);
    bookingFindByIdMock.mockResolvedValue(makeBooking()); // reload still PENDING

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("NOT_APPLIED");
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(recordErrorMock).toHaveBeenCalledTimes(1);
  });

  it("retries from a repeated callback for an already-PAID payment", async () => {
    paymentFindByTranMock.mockResolvedValue(makePayment({ status: "PAID", valId: "val-1" }));
    confirmIfPendingMock.mockResolvedValueOnce(null);

    await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });
    expect(markAppliedMock).not.toHaveBeenCalled();

    confirmIfPendingMock.mockResolvedValue(makeBooking({ status: "CONFIRMED" }));
    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(markAppliedMock).toHaveBeenCalledTimes(1);
  });

  it("treats an already-CONFIRMED booking idempotently", async () => {
    bookingFindByIdMock.mockResolvedValue(makeBooking({ status: "CONFIRMED" }));

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("APPLIED");
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(confirmSeatsMock).toHaveBeenCalled();
  });

  it("stays unapplied when seat confirmation fails", async () => {
    confirmSeatsMock.mockResolvedValue({ modifiedCount: 0 }); // holds stay HELD

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("NOT_APPLIED");
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(recordErrorMock).toHaveBeenCalledWith(
      "payment-1",
      "Seat reservations were not all confirmed",
    );
  });

  it("recovers seat confirmation on a later retry", async () => {
    confirmSeatsMock.mockResolvedValueOnce({ modifiedCount: 0 });
    const first = await paymentService.applyPayment("payment-1");
    expect(first.status).toBe("NOT_APPLIED");

    confirmSeatsMock.mockImplementation(async () => {
      seatsConfirmed = true;
      return { modifiedCount: 1 };
    });
    const second = await paymentService.applyPayment("payment-1");

    expect(second.status).toBe("APPLIED");
    expect(markAppliedMock).toHaveBeenCalledTimes(1);
  });

  it("does not repeat harmful operations once applied", async () => {
    paymentFindByIdMock.mockResolvedValue(
      makePayment({ status: "PAID", appliedAt: new Date() }),
    );

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("ALREADY_APPLIED");
    expect(incrementAttemptsMock).not.toHaveBeenCalled();
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(confirmSeatsMock).not.toHaveBeenCalled();
    expect(markAppliedMock).not.toHaveBeenCalled();
  });

  it("keeps an already-APPLIED payment unchanged", async () => {
    const applied = makePayment({
      status: "PAID",
      appliedAt: new Date("2026-01-01T00:00:00Z"),
    });
    paymentFindByIdMock.mockResolvedValue(applied);

    const result = await paymentService.applyPayment("payment-1");

    expect(result).toEqual({
      status: "ALREADY_APPLIED",
      paymentId: "payment-1",
      bookingId: "booking-1",
    });
    expect(recordErrorMock).not.toHaveBeenCalled();
    expect(markAppliedMock).not.toHaveBeenCalled();
  });

  it.each(["EXPIRED", "CANCELLED"])("never auto-confirms a %s booking", async (status) => {
    bookingFindByIdMock.mockResolvedValue(makeBooking({ status }));

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("NOT_APPLIED");
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(recordErrorMock).toHaveBeenCalled();
  });

  it("does not duplicate the booking mutation under concurrent attempts", async () => {
    let applied = false;
    let bookingConfirmWins = 0;

    paymentFindByIdMock.mockImplementation(async () =>
      applied ? makePayment({ status: "PAID", appliedAt: new Date() }) : paidPayment(),
    );
    bookingFindByIdMock.mockImplementation(async () =>
      makeBooking({ status: bookingConfirmWins > 0 ? "CONFIRMED" : "PENDING" }),
    );
    confirmIfPendingMock.mockImplementation(async () => {
      if (bookingConfirmWins > 0) return null;
      bookingConfirmWins += 1;
      return makeBooking({ status: "CONFIRMED" });
    });
    markAppliedMock.mockImplementation(async () => {
      if (applied) return null;
      applied = true;
      return makePayment({ status: "PAID", appliedAt: new Date() });
    });

    const results = await Promise.all([
      paymentService.applyPayment("payment-1"),
      paymentService.applyPayment("payment-1"),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([
      "ALREADY_APPLIED",
      "APPLIED",
    ]);
    expect(bookingConfirmWins).toBe(1);
    expect(applied).toBe(true);
  });
});

describe("PAID-but-unapplied reconciliation (H1)", () => {
  it("applies a recoverable payment", async () => {
    findUnappliedPaidMock.mockResolvedValue([makePayment({ status: "PAID" })]);
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));

    const result = await paymentService.reconcileUnappliedPayments();

    expect(result).toMatchObject({ processed: 1, applied: 1, review: 0 });
    expect(markReviewMock).not.toHaveBeenCalled();
  });

  it("parks a permanently unappliable payment for manual review", async () => {
    findUnappliedPaidMock.mockResolvedValue([makePayment({ status: "PAID" })]);
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));
    confirmIfPendingMock.mockResolvedValue(null);
    bookingFindByIdMock.mockResolvedValue(makeBooking({ expiresAt: past() }));

    const result = await paymentService.reconcileUnappliedPayments();

    expect(result).toMatchObject({ processed: 1, review: 1 });
    expect(markReviewMock).toHaveBeenCalledWith("payment-1", expect.any(String));
    expect(transitionBookingMock).toHaveBeenCalled();
  });

  it("defers a transient failure until the retry threshold", async () => {
    findUnappliedPaidMock.mockResolvedValue([
      makePayment({ status: "PAID", applyAttempts: 0 }),
    ]);
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));
    confirmIfPendingMock.mockResolvedValue(null);
    bookingFindByIdMock.mockResolvedValue(makeBooking()); // still PENDING

    const result = await paymentService.reconcileUnappliedPayments();

    expect(result).toMatchObject({ processed: 1, deferred: 1, review: 0 });
    expect(markReviewMock).not.toHaveBeenCalled();
  });
});

describe("expiry-aware payment application", () => {
  beforeEach(() => {
    paymentFindByIdMock.mockResolvedValue(makePayment({ status: "PAID" }));
  });

  it("keeps the payment PAID but unapplied when the booking hold expired at the atomic update", async () => {
    confirmIfPendingMock.mockResolvedValue(null);
    bookingFindByIdMock.mockResolvedValue(makeBooking({ expiresAt: past() }));

    const result = await paymentService.applyPayment("payment-1");

    expect(result).toEqual({
      status: "NOT_APPLIED",
      paymentId: "payment-1",
      bookingId: "booking-1",
      reason: "Booking hold expired before confirmation",
    });
    expect(recordErrorMock).toHaveBeenCalledWith(
      "payment-1",
      "Booking hold expired before confirmation",
    );
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(confirmSeatsMock).not.toHaveBeenCalled();
  });

  it("does not mark the payment applied when only some seat reservations are confirmed", async () => {
    confirmIfPendingMock.mockResolvedValue(
      makeBooking({ status: "CONFIRMED", seatReservationIds: ["res-1", "res-2"] }),
    );
    reservationsMock.mockResolvedValue([
      { _id: "res-1", status: "CONFIRMED", expiresAt: null },
      { _id: "res-2", status: "HELD", expiresAt: past() },
    ]);
    confirmSeatsMock.mockResolvedValue({ modifiedCount: 1 });

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("NOT_APPLIED");
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(recordErrorMock).toHaveBeenCalledWith(
      "payment-1",
      "Seat reservations were not all confirmed",
    );
  });

  it("does not revive an EXPIRED booking on retry", async () => {
    bookingFindByIdMock.mockResolvedValue(makeBooking({ status: "EXPIRED" }));

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("NOT_APPLIED");
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(confirmSeatsMock).not.toHaveBeenCalled();
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(recordErrorMock).toHaveBeenCalledWith("payment-1", "Booking is EXPIRED");
  });

  it("does not confirm the booking when expiry cleanup wins the race", async () => {
    let reads = 0;
    bookingFindByIdMock.mockImplementation(async () => {
      reads += 1;
      return reads === 1
        ? makeBooking({ status: "PENDING", expiresAt: past() })
        : makeBooking({ status: "EXPIRED", expiresAt: past() });
    });
    // The atomic confirmation loses because the cleanup transitioned the
    // booking to EXPIRED first.
    confirmIfPendingMock.mockResolvedValue(null);

    const result = await paymentService.applyPayment("payment-1");

    expect(result.status).toBe("NOT_APPLIED");
    expect(markAppliedMock).not.toHaveBeenCalled();
    expect(confirmSeatsMock).not.toHaveBeenCalled();
  });

  it("uses a fresh timestamp for booking confirmation and a separate one for seats", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-10T10:00:00.000Z"));
      confirmIfPendingMock.mockImplementation(async () => {
        vi.setSystemTime(new Date("2026-12-10T10:00:05.000Z"));
        return makeBooking({ status: "CONFIRMED" });
      });

      await paymentService.applyPayment("payment-1");

      const bookingNow = confirmIfPendingMock.mock.calls[0][1] as Date;
      const seatNow = confirmSeatsMock.mock.calls[0][1] as Date;
      expect(bookingNow.toISOString()).toBe("2026-12-10T10:00:00.000Z");
      expect(seatNow.getTime()).toBeGreaterThan(bookingNow.getTime());
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not confirm seats when the hold expires between booking and seat confirmation", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-10T09:59:59.000Z"));
      const expiresAt = new Date("2026-12-10T10:00:00.000Z");
      bookingFindByIdMock.mockResolvedValue(makeBooking({ expiresAt }));
      confirmIfPendingMock.mockImplementation(async () => {
        // Time passes while the booking update runs.
        vi.setSystemTime(new Date("2026-12-10T10:00:01.000Z"));
        return makeBooking({ status: "CONFIRMED", expiresAt });
      });
      // The expiry-aware database condition rejects the now-expired hold.
      confirmSeatsMock.mockResolvedValue({ modifiedCount: 0 });

      const result = await paymentService.applyPayment("payment-1");

      const seatNow = confirmSeatsMock.mock.calls[0][1] as Date;
      expect(seatNow.getTime()).toBeGreaterThan(expiresAt.getTime());
      expect(result.status).toBe("NOT_APPLIED");
      expect(markAppliedMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("completes an already-paid booking after cleanup promoted its expired holds", async () => {
    let reservationStatus = "HELD";
    let applied = false;
    const expiresAt = past();
    bookingFindByIdMock.mockResolvedValue(makeBooking({ status: "CONFIRMED", expiresAt }));
    reservationsMock.mockImplementation(async () => [
      {
        _id: "res-1",
        status: reservationStatus,
        expiresAt: reservationStatus === "CONFIRMED" ? null : expiresAt,
      },
    ]);
    // The payment path never matches an expired HELD row.
    confirmSeatsMock.mockResolvedValue({ modifiedCount: 0 });
    markAppliedMock.mockImplementation(async () => {
      if (applied) return null;
      applied = true;
      return makePayment({ status: "PAID", appliedAt: new Date() });
    });
    paymentFindByIdMock.mockImplementation(async () =>
      applied
        ? makePayment({ status: "PAID", appliedAt: new Date() })
        : makePayment({ status: "PAID" }),
    );

    const first = await paymentService.applyPayment("payment-1");
    expect(first.status).toBe("NOT_APPLIED");
    expect(markAppliedMock).not.toHaveBeenCalled();

    // Cleanup sweep promotes the hold because the booking is already confirmed.
    reservationStatus = "CONFIRMED";

    const second = await paymentService.applyPayment("payment-1");
    expect(second.status).toBe("APPLIED");
    expect(markAppliedMock).toHaveBeenCalledTimes(1);

    const third = await paymentService.applyPayment("payment-1");
    expect(third.status).toBe("ALREADY_APPLIED");
    expect(markAppliedMock).toHaveBeenCalledTimes(1);
  });
});

function duplicateKeyError(fields: Record<string, unknown>) {
  return Object.assign(new Error("E11000 duplicate key error"), {
    code: 11000,
    keyPattern: fields,
    keyValue: fields,
  });
}

describe("duplicate successful payment prevention", () => {
  it("allows the first payment for a booking to become PAID", async () => {
    paymentFindByIdMock.mockResolvedValue(
      makePayment({ status: "PAID", appliedAt: new Date() }),
    );

    const result = await paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(markPaidMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a second payment for the same booking", async () => {
    paymentFindByTranMock.mockResolvedValue(
      makePayment({ _id: "payment-2", transactionId: "tran-2" }),
    );
    validateMock.mockResolvedValue({ ...validation, tran_id: "tran-2" });
    markPaidMock.mockRejectedValue(duplicateKeyError({ bookingId: "booking-1" }));

    await expect(
      paymentService.handleSuccess({ tran_id: "tran-2", val_id: "val-2" }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(markPaidMock).toHaveBeenCalledTimes(1);
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(markAppliedMock).not.toHaveBeenCalled();
  });

  it("does not expose database internals in the duplicate conflict", async () => {
    paymentFindByTranMock.mockResolvedValue(
      makePayment({ _id: "payment-2", transactionId: "tran-2" }),
    );
    validateMock.mockResolvedValue({ ...validation, tran_id: "tran-2" });
    markPaidMock.mockRejectedValue(duplicateKeyError({ bookingId: "booking-1" }));

    const error = await paymentService
      .handleSuccess({ tran_id: "tran-2", val_id: "val-2" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ConflictError);
    const serialized = JSON.stringify({
      message: (error as Error).message,
      details: (error as { details?: unknown }).details,
    });
    expect(serialized).not.toMatch(
      /E11000|keyValue|keyPattern|payment_booking_paid_unique|bookingId/,
    );
  });

  it("lets only one of two concurrent payments for the same booking become PAID", async () => {
    let paid = false;

    paymentFindByTranMock.mockImplementation(async (tranId: string) =>
      makePayment({
        _id: tranId === "tran-1" ? "payment-1" : "payment-2",
        transactionId: tranId,
      }),
    );
    validateMock.mockImplementation(async (valId: string) => ({
      status: "VALID",
      tran_id: valId === "val-1" ? "tran-1" : "tran-2",
      amount: "500",
      currency: "BDT",
    }));
    markPaidMock.mockImplementation(async () => {
      if (paid) throw duplicateKeyError({ bookingId: "booking-1" });
      paid = true;
      return makePayment({ status: "PAID" });
    });
    paymentFindByIdMock.mockResolvedValue(
      makePayment({ status: "PAID", appliedAt: new Date() }),
    );

    const results = await Promise.allSettled([
      paymentService.handleSuccess({ tran_id: "tran-1", val_id: "val-1" }),
      paymentService.handleSuccess({ tran_id: "tran-2", val_id: "val-2" }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);
  });

  it("still allows a PAID payment for a different booking", async () => {
    paymentFindByTranMock.mockResolvedValue(
      makePayment({ _id: "payment-3", transactionId: "tran-3" }),
    );
    validateMock.mockResolvedValue({ ...validation, tran_id: "tran-3" });
    bookingFindByIdMock.mockResolvedValue(makeBooking({ _id: "booking-2" }));
    markPaidMock.mockResolvedValue(
      makePayment({ _id: "payment-3", transactionId: "tran-3", status: "PAID" }),
    );
    paymentFindByIdMock.mockResolvedValue(
      makePayment({ _id: "payment-3", status: "PAID", appliedAt: new Date() }),
    );

    const result = await paymentService.handleSuccess({ tran_id: "tran-3", val_id: "val-3" });

    expect(result).toMatchObject({ status: "PAID" });
    expect(markPaidMock).toHaveBeenCalledTimes(1);
  });
});
