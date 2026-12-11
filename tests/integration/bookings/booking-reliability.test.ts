import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  transitionStatusMock,
  claimForExpiryMock,
  findExpiredPendingMock,
  findSeatReservationsByIdsMock,
  releaseInventorySeatsMock,
  deleteHeldReservationsByIdsMock,
  findExpiredHoldsMock,
  confirmForConfirmedBookingMock,
  findStalePendingHoldsMock,
  findByCreationOperationIdMock,
  findReservationsByBookingIdMock,
  findReservationsByOperationIdMock,
  deleteHeldReservationsByBookingIdMock,
  deleteHeldReservationsByOperationIdMock,
  claimIncompleteForRecoveryMock,
  releasePendingHoldMock,
  finalizePendingHoldMock,
  deleteIncompleteBookingMock,
  deletePassengersByBookingIdMock,
  updateBookingMock,
  confirmIfPendingMock,
  confirmSeatsMock,
  paymentFindByIdMock,
  findPaidByBookingMock,
  markReviewMock,
  incrementAttemptsMock,
  markAppliedMock,
  recordApplyErrorMock,
} = vi.hoisted(() => ({
  transitionStatusMock: vi.fn(),
  claimForExpiryMock: vi.fn(),
  findExpiredPendingMock: vi.fn(),
  findSeatReservationsByIdsMock: vi.fn(),
  releaseInventorySeatsMock: vi.fn(),
  deleteHeldReservationsByIdsMock: vi.fn(),
  findExpiredHoldsMock: vi.fn(),
  confirmForConfirmedBookingMock: vi.fn(),
  findStalePendingHoldsMock: vi.fn(),
  findByCreationOperationIdMock: vi.fn(),
  findReservationsByBookingIdMock: vi.fn(),
  findReservationsByOperationIdMock: vi.fn(),
  deleteHeldReservationsByBookingIdMock: vi.fn(),
  deleteHeldReservationsByOperationIdMock: vi.fn(),
  claimIncompleteForRecoveryMock: vi.fn(),
  releasePendingHoldMock: vi.fn(),
  finalizePendingHoldMock: vi.fn(),
  deleteIncompleteBookingMock: vi.fn(),
  deletePassengersByBookingIdMock: vi.fn(),
  updateBookingMock: vi.fn(),
  confirmIfPendingMock: vi.fn(),
  confirmSeatsMock: vi.fn(),
  paymentFindByIdMock: vi.fn(),
  findPaidByBookingMock: vi.fn(),
  markReviewMock: vi.fn(),
  incrementAttemptsMock: vi.fn(),
  markAppliedMock: vi.fn(),
  recordApplyErrorMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getStationScopeIds: vi.fn(async () => null),
}));

vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    transitionStatus: transitionStatusMock,
    claimForExpiry: claimForExpiryMock,
    findExpiredPending: findExpiredPendingMock,
    findSeatReservationsByIds: findSeatReservationsByIdsMock,
    releaseInventorySeats: releaseInventorySeatsMock,
    deleteHeldSeatReservationsByIds: deleteHeldReservationsByIdsMock,
    findExpiredHeldReservations: findExpiredHoldsMock,
    confirmSeatReservationsForConfirmedBooking: confirmForConfirmedBookingMock,
    findStalePendingHolds: findStalePendingHoldsMock,
    findByCreationOperationId: findByCreationOperationIdMock,
    findSeatReservationsByBookingId: findReservationsByBookingIdMock,
    findSeatReservationsByOperationId: findReservationsByOperationIdMock,
    deleteHeldSeatReservationsByBookingId: deleteHeldReservationsByBookingIdMock,
    deleteHeldSeatReservationsByOperationId: deleteHeldReservationsByOperationIdMock,
    claimIncompleteForRecovery: claimIncompleteForRecoveryMock,
    findStaleRecoveringBookings: vi.fn(async () => []),
    releasePendingHold: releasePendingHoldMock,
    finalizePendingHold: finalizePendingHoldMock,
    deleteIncompleteById: deleteIncompleteBookingMock,
    deletePassengersByBookingId: deletePassengersByBookingIdMock,
    updateById: updateBookingMock,
    confirmIfPending: confirmIfPendingMock,
    confirmSeatReservations: confirmSeatsMock,
    findById: vi.fn(),
  },
}));

vi.mock("@/repositories/payment.repository", () => ({
  paymentRepository: {
    findById: paymentFindByIdMock,
    findPaidByBookingId: findPaidByBookingMock,
    markReviewRequired: markReviewMock,
    incrementApplyAttempts: incrementAttemptsMock,
    markAppliedIfPaid: markAppliedMock,
    recordApplyError: recordApplyErrorMock,
  },
}));

import { bookingService } from "@/services/booking.service";
import { paymentService } from "@/services/payment.service";
import { bookingRepository } from "@/repositories/booking.repository";

const BOOKING_ID = "booking-1";
const INVENTORY_ID = "inventory-1";
const OPERATION_ID = "operation-1";
const RESERVATION_ID = "reservation-1";

function booking(overrides: Record<string, unknown> = {}) {
  return {
    _id: BOOKING_ID,
    status: "PENDING",
    paymentStatus: "PENDING",
    creationState: "COMPLETE",
    seatReservationIds: [RESERVATION_ID],
    passengerIds: ["passenger-1"],
    expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function reservation(overrides: Record<string, unknown> = {}) {
  return {
    _id: RESERVATION_ID,
    journeyInventoryId: INVENTORY_ID,
    bookingId: BOOKING_ID,
    status: "HELD",
    expiresAt: new Date(0),
    ...overrides,
  };
}

beforeEach(() => {
  for (const mock of [
    transitionStatusMock,
    claimForExpiryMock,
    findExpiredPendingMock,
    findSeatReservationsByIdsMock,
    releaseInventorySeatsMock,
    deleteHeldReservationsByIdsMock,
    findExpiredHoldsMock,
    confirmForConfirmedBookingMock,
    findStalePendingHoldsMock,
    findByCreationOperationIdMock,
    findReservationsByBookingIdMock,
    findReservationsByOperationIdMock,
    deleteHeldReservationsByBookingIdMock,
    deleteHeldReservationsByOperationIdMock,
    claimIncompleteForRecoveryMock,
    releasePendingHoldMock,
    finalizePendingHoldMock,
    deleteIncompleteBookingMock,
    deletePassengersByBookingIdMock,
    updateBookingMock,
    confirmIfPendingMock,
    confirmSeatsMock,
    paymentFindByIdMock,
    findPaidByBookingMock,
    markReviewMock,
    incrementAttemptsMock,
    markAppliedMock,
    recordApplyErrorMock,
  ]) {
    mock.mockReset();
  }

  findExpiredPendingMock.mockResolvedValue([]);
  findExpiredHoldsMock.mockResolvedValue([]);
  findSeatReservationsByIdsMock.mockResolvedValue([]);
  findStalePendingHoldsMock.mockResolvedValue([]);
  findByCreationOperationIdMock.mockResolvedValue(null);
  findReservationsByBookingIdMock.mockResolvedValue([]);
  findReservationsByOperationIdMock.mockResolvedValue([]);
  deleteHeldReservationsByOperationIdMock.mockResolvedValue({ deletedCount: 0 });
  claimIncompleteForRecoveryMock.mockResolvedValue(booking({ creationState: "RECOVERING" }));
  releasePendingHoldMock.mockResolvedValue(true);
  finalizePendingHoldMock.mockResolvedValue({ modifiedCount: 1 });
  deleteHeldReservationsByIdsMock.mockResolvedValue({ deletedCount: 0 });
  deleteHeldReservationsByBookingIdMock.mockResolvedValue({ deletedCount: 0 });
  releaseInventorySeatsMock.mockResolvedValue({ modifiedCount: 1 });
  findPaidByBookingMock.mockResolvedValue(null);
  markReviewMock.mockResolvedValue({});
  confirmForConfirmedBookingMock.mockResolvedValue({ modifiedCount: 1 });
});

describe("H1/H2 - expiry and captured payments", () => {
  it("does not release seats when a PAID payment exists; parks the booking", async () => {
    findExpiredPendingMock.mockResolvedValue([booking()]);
    claimForExpiryMock.mockResolvedValueOnce(booking({ status: "EXPIRED" }));
    transitionStatusMock.mockResolvedValueOnce(booking({ status: "PAYMENT_REVIEW" }));
    findPaidByBookingMock.mockResolvedValue({ _id: "payment-1", status: "PAID" });

    const result = await bookingService.expirePendingBookings();

    expect(result).toMatchObject({ expired: 1, releasedSeats: 0, paymentReview: 1 });
    expect(markReviewMock).toHaveBeenCalledWith("payment-1", expect.any(String));
    expect(deleteHeldReservationsByIdsMock).not.toHaveBeenCalled();
    expect(releaseInventorySeatsMock).not.toHaveBeenCalled();
  });

  it("releases exactly the reservations actually deleted for an unpaid expiry", async () => {
    findExpiredPendingMock.mockResolvedValue([booking()]);
    claimForExpiryMock.mockResolvedValue(booking({ status: "EXPIRED" }));
    findSeatReservationsByIdsMock.mockResolvedValue([
      reservation(),
      reservation({ _id: "reservation-2" }),
    ]);
    // One row was confirmed/deleted concurrently.
    deleteHeldReservationsByIdsMock.mockResolvedValue({ deletedCount: 1 });

    const result = await bookingService.expirePendingBookings();

    expect(result).toMatchObject({ expired: 1, releasedSeats: 1 });
    expect(releaseInventorySeatsMock).toHaveBeenCalledWith(INVENTORY_ID, 1);
  });

  it("a repeated expiry run cannot claim the booking twice", async () => {
    findExpiredPendingMock.mockResolvedValue([booking()]);
    claimForExpiryMock
      .mockResolvedValueOnce(booking({ status: "EXPIRED" }))
      .mockResolvedValueOnce(null);
    findSeatReservationsByIdsMock.mockResolvedValue([reservation()]);
    deleteHeldReservationsByIdsMock.mockResolvedValue({ deletedCount: 1 });

    await bookingService.expirePendingBookings();
    // The second run would find nothing in a real DB; simulate a stale read
    // where the claim still loses.
    const second = await bookingService.expirePendingBookings();

    expect(second.expired).toBe(0);
    expect(releaseInventorySeatsMock).toHaveBeenCalledTimes(1);
  });

  it("skips an interrupted creation and lets its marker recovery own the seats", async () => {
    findExpiredPendingMock.mockResolvedValue([booking({ creationState: "HOLDING" })]);

    const result = await bookingService.expirePendingBookings();

    expect(result.expired).toBe(0);
    expect(claimForExpiryMock).not.toHaveBeenCalled();
    expect(deleteHeldReservationsByIdsMock).not.toHaveBeenCalled();
  });
});

describe("H2 - expiry sweep versus payment confirmation", () => {
  it("ordering A: payment confirms first, so the sweep cannot claim or release", async () => {
    let bookingStatus = "PENDING";
    const held = reservation();

    (bookingRepository.findById as ReturnType<typeof vi.fn>).mockImplementation(
      async () => booking({ status: bookingStatus }),
    );
    findExpiredHoldsMock.mockResolvedValue([held]);
    claimForExpiryMock.mockImplementation(async () => {
      if (bookingStatus !== "PENDING") return null;
      bookingStatus = "EXPIRED";
      return booking({ status: bookingStatus });
    });

    // Payment won the CAS before the sweep's claim.
    bookingStatus = "CONFIRMED";
    const released = await bookingService.cleanupExpiredHolds();

    expect(released).toBe(0);
    expect(claimForExpiryMock).not.toHaveBeenCalled();
    expect(deleteHeldReservationsByIdsMock).not.toHaveBeenCalled();
    expect(releaseInventorySeatsMock).not.toHaveBeenCalled();
  });

  it("ordering B: expiry claims first, releases once, and payment confirmation then loses", async () => {
    const held = reservation();
    let bookingStatus = "PENDING";
    let reservationStatus = "HELD";

    (bookingRepository.findById as ReturnType<typeof vi.fn>).mockImplementation(
      async () => booking({ status: bookingStatus }),
    );
    findExpiredHoldsMock.mockResolvedValue([held]);
    claimForExpiryMock.mockImplementation(async () => {
      if (bookingStatus !== "PENDING") return null;
      bookingStatus = "EXPIRED";
      return booking({ status: bookingStatus });
    });
    deleteHeldReservationsByIdsMock.mockImplementation(async () => {
      if (reservationStatus !== "HELD") return { deletedCount: 0 };
      reservationStatus = "DELETED";
      return { deletedCount: 1 };
    });
    confirmIfPendingMock.mockImplementation(async () => {
      if (bookingStatus !== "PENDING") return null;
      bookingStatus = "CONFIRMED";
      return booking({ status: bookingStatus });
    });
    findSeatReservationsByIdsMock.mockImplementation(async () =>
      reservationStatus === "DELETED"
        ? []
        : [{ ...held, status: reservationStatus }],
    );
    paymentFindByIdMock.mockResolvedValue({
      _id: "payment-1",
      status: "PAID",
      bookingId: BOOKING_ID,
      amount: 500,
    });

    const released = await bookingService.cleanupExpiredHolds();
    expect(released).toBe(1);
    expect(releaseInventorySeatsMock).toHaveBeenCalledWith(INVENTORY_ID, 1);

    const application = await paymentService.applyPayment("payment-1");

    expect(application.status).toBe("NOT_APPLIED");
    expect(confirmIfPendingMock).not.toHaveBeenCalled();
    expect(bookingStatus).toBe("EXPIRED");
  });

  it("a stale PENDING read cannot release after the claim loses", async () => {
    (bookingRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
      booking({ status: "PENDING" }),
    );
    findExpiredHoldsMock.mockResolvedValue([reservation()]);
    // The booking was confirmed between the read and the claim.
    claimForExpiryMock.mockResolvedValue(null);

    const released = await bookingService.cleanupExpiredHolds();

    expect(released).toBe(0);
    expect(deleteHeldReservationsByIdsMock).not.toHaveBeenCalled();
    expect(releaseInventorySeatsMock).not.toHaveBeenCalled();
  });
});

describe("H3 - interrupted booking creation recovery", () => {
  const staleHold = {
    inventoryId: INVENTORY_ID,
    operationId: OPERATION_ID,
    count: 2,
    createdAt: new Date(0),
  };

  it("restores capacity after a crash that happened right after the decrement", async () => {
    findStalePendingHoldsMock.mockResolvedValue([staleHold]);

    const result = await bookingService.recoverInterruptedBookings();

    expect(result).toMatchObject({ recoveredOperations: 1, restoredSeats: 2 });
    expect(releasePendingHoldMock).toHaveBeenCalledWith(INVENTORY_ID, OPERATION_ID);
    expect(deleteHeldReservationsByBookingIdMock).not.toHaveBeenCalled();
  });

  it("recovers a partial reservation insert without releasing valid seats twice", async () => {
    findStalePendingHoldsMock.mockResolvedValue([staleHold]);
    findByCreationOperationIdMock.mockResolvedValue(booking({ creationState: "HOLDING" }));
    findReservationsByOperationIdMock.mockResolvedValue([
      reservation({ _id: "reservation-1" }),
      reservation({ _id: "reservation-2" }),
    ]);
    deleteIncompleteBookingMock.mockResolvedValue(booking({ creationState: "HOLDING" }));

    const result = await bookingService.recoverInterruptedBookings();

    expect(result).toMatchObject({ recoveredOperations: 1, restoredSeats: 2 });
    expect(claimIncompleteForRecoveryMock).toHaveBeenCalledWith(BOOKING_ID);
    expect(deleteHeldReservationsByOperationIdMock).toHaveBeenCalledWith(OPERATION_ID);
    expect(releasePendingHoldMock).toHaveBeenCalledWith(INVENTORY_ID, OPERATION_ID);
    expect(deletePassengersByBookingIdMock).toHaveBeenCalledWith(BOOKING_ID);
  });

  it("is idempotent: a second run cannot restore the same marker again", async () => {
    findStalePendingHoldsMock.mockResolvedValue([staleHold]);
    releasePendingHoldMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    const first = await bookingService.recoverInterruptedBookings();
    const second = await bookingService.recoverInterruptedBookings();

    expect(first.restoredSeats).toBe(2);
    expect(second.restoredSeats).toBe(0);
    expect(releasePendingHoldMock).toHaveBeenCalledTimes(2);
  });

  it("finalizes a committed booking without releasing its valid HELD seats", async () => {
    findStalePendingHoldsMock.mockResolvedValue([staleHold]);
    findByCreationOperationIdMock.mockResolvedValue(booking({ creationState: "COMPLETE" }));
    findReservationsByBookingIdMock.mockResolvedValue([reservation()]);

    const result = await bookingService.recoverInterruptedBookings();

    expect(result).toMatchObject({ finalizedOperations: 1, restoredSeats: 0 });
    expect(finalizePendingHoldMock).toHaveBeenCalledWith(INVENTORY_ID, OPERATION_ID);
    expect(releasePendingHoldMock).not.toHaveBeenCalled();
    expect(deleteHeldReservationsByBookingIdMock).not.toHaveBeenCalled();
  });

  it("never releases a CONFIRMED reservation; flags the operation for review", async () => {
    findStalePendingHoldsMock.mockResolvedValue([staleHold]);
    findByCreationOperationIdMock.mockResolvedValue(booking({ creationState: "HOLDING" }));
    findReservationsByOperationIdMock.mockResolvedValue([
      reservation({ status: "CONFIRMED", expiresAt: null }),
    ]);

    const result = await bookingService.recoverInterruptedBookings();

    expect(result).toMatchObject({ reviewRequired: 1, restoredSeats: 0 });
    expect(finalizePendingHoldMock).toHaveBeenCalledWith(INVENTORY_ID, OPERATION_ID);
    expect(releasePendingHoldMock).not.toHaveBeenCalled();
    expect(deleteHeldReservationsByOperationIdMock).not.toHaveBeenCalled();
    expect(updateBookingMock).toHaveBeenCalledWith(BOOKING_ID, {
      $set: { status: "PAYMENT_REVIEW" },
    });
  });
});
