import { beforeEach, describe, expect, it, vi } from "vitest";

const { bookingUpdateMock, seatUpdateMock, seatDeleteMock } = vi.hoisted(() => ({
  bookingUpdateMock: vi.fn(),
  seatUpdateMock: vi.fn(),
  seatDeleteMock: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/booking.model", () => ({
  BookingModel: { findOneAndUpdate: bookingUpdateMock },
}));

vi.mock("@/models/seat-reservation.model", () => ({
  SeatReservationModel: {
    updateMany: seatUpdateMock,
    deleteMany: seatDeleteMock,
  },
}));

import { bookingRepository } from "@/repositories/booking.repository";

const NOW = new Date("2026-12-10T10:00:00.000Z");

function lean(value: unknown) {
  return { lean: async () => value };
}

beforeEach(() => {
  bookingUpdateMock.mockReset();
  seatUpdateMock.mockReset();
  seatDeleteMock.mockReset();
  bookingUpdateMock.mockReturnValue(lean({ _id: "booking-1", status: "CONFIRMED" }));
  seatUpdateMock.mockResolvedValue({ modifiedCount: 1 });
  seatDeleteMock.mockResolvedValue({ deletedCount: 1 });
});

describe("confirmIfPending", () => {
  it("rejects expired bookings inside the atomic update filter", async () => {
    await bookingRepository.confirmIfPending("booking-1", NOW);

    expect(bookingUpdateMock).toHaveBeenCalledTimes(1);
    const [filter, update, options] = bookingUpdateMock.mock.calls[0];

    expect(filter).toEqual({
      _id: "booking-1",
      status: "PENDING",
      $or: [{ expiresAt: { $gt: NOW } }, { expiresAt: null }],
    });
    // One timestamp drives both the guard and the recorded confirmation time.
    expect(update).toEqual({
      $set: { status: "CONFIRMED", paymentStatus: "PAID", confirmedAt: NOW },
    });
    expect(options).toEqual({ new: true, runValidators: true });
  });

  it("keeps the existing policy for bookings without expiresAt", async () => {
    // `{ expiresAt: null }` matches both an explicit null and a missing field,
    // mirroring `isExpired()` which treats a missing date as not expired.
    await bookingRepository.confirmIfPending("booking-1", NOW);
    const [filter] = bookingUpdateMock.mock.calls[0];
    expect(filter.$or).toContainEqual({ expiresAt: null });
  });

  it("returns null when the atomic update does not match", async () => {
    bookingUpdateMock.mockReturnValue(lean(null));
    await expect(bookingRepository.confirmIfPending("booking-1", NOW)).resolves.toBeNull();
  });
});

describe("confirmSeatReservations", () => {
  it("only confirms HELD reservations that are unexpired at now", async () => {
    await bookingRepository.confirmSeatReservations(["res-1", "res-2"], NOW);

    expect(seatUpdateMock).toHaveBeenCalledWith(
      {
        _id: { $in: ["res-1", "res-2"] },
        status: "HELD",
        $or: [{ expiresAt: { $gt: NOW } }, { expiresAt: null }],
      },
      { $set: { status: "CONFIRMED", expiresAt: null } },
    );
  });

  it("never matches RELEASED or EXPIRED reservations", async () => {
    await bookingRepository.confirmSeatReservations(["res-1"], NOW);
    const [filter] = seatUpdateMock.mock.calls[0];
    expect(filter.status).toBe("HELD");
  });
});

describe("confirmSeatReservationsForConfirmedBooking", () => {
  it("promotes HELD seats of an already-confirmed booking regardless of hold expiry", async () => {
    await bookingRepository.confirmSeatReservationsForConfirmedBooking(["res-1"]);

    expect(seatUpdateMock).toHaveBeenCalledWith(
      { _id: { $in: ["res-1"] }, status: "HELD" },
      { $set: { status: "CONFIRMED", expiresAt: null } },
    );
  });
});

describe("deleteHeldSeatReservationsByIds", () => {
  it("deletes only HELD reservations", async () => {
    await bookingRepository.deleteHeldSeatReservationsByIds(["res-1", "res-2"]);

    expect(seatDeleteMock).toHaveBeenCalledWith({
      _id: { $in: ["res-1", "res-2"] },
      status: "HELD",
    });
  });

  it("returns the actual deleted count for inventory restoration", async () => {
    seatDeleteMock.mockResolvedValue({ deletedCount: 1 });

    const result = await bookingRepository.deleteHeldSeatReservationsByIds([
      "res-1",
      "res-2",
    ]);

    expect(result).toEqual({ deletedCount: 1 });
  });
});
