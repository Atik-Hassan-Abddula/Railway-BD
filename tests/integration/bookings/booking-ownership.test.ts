import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  findByIdMock,
  transitionStatusMock,
  listMock,
  findReservationsMock,
  deleteReservationsMock,
  releaseSeatsMock,
  findExpiredHoldsMock,
  confirmForConfirmedBookingMock,
  deleteHeldReservationsMock,
  claimForExpiryMock,
  getStationScopeMock,
} = vi.hoisted(() => ({
  findByIdMock: vi.fn(),
  transitionStatusMock: vi.fn(),
  listMock: vi.fn(),
  findReservationsMock: vi.fn(),
  deleteReservationsMock: vi.fn(),
  releaseSeatsMock: vi.fn(),
  findExpiredHoldsMock: vi.fn(),
  confirmForConfirmedBookingMock: vi.fn(),
  deleteHeldReservationsMock: vi.fn(),
  claimForExpiryMock: vi.fn(),
  getStationScopeMock: vi.fn(async (): Promise<string[] | null> => null),
}));

vi.mock("@/lib/session", () => ({ getStationScopeIds: getStationScopeMock }));

vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    findById: findByIdMock,
    transitionStatus: transitionStatusMock,
    list: listMock,
    findSeatReservationsByIds: findReservationsMock,
    deleteSeatReservationsByIds: deleteReservationsMock,
    releaseInventorySeats: releaseSeatsMock,
    findExpiredHeldReservations: findExpiredHoldsMock,
    confirmSeatReservationsForConfirmedBooking: confirmForConfirmedBookingMock,
    deleteHeldSeatReservationsByIds: deleteHeldReservationsMock,
    claimForExpiry: claimForExpiryMock,
  },
}));

vi.mock("@/repositories/payment.repository", () => ({
  paymentRepository: {
    findPaidByBookingId: vi.fn(async () => null),
    markReviewRequired: vi.fn(async () => null),
  },
}));

import { bookingService } from "@/services/booking.service";
import { ROLES } from "@/config/roles.config";
import { ForbiddenError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";

const passengerA: CurrentUser = {
  id: "user-a",
  email: "a@example.com",
  name: "A",
  role: ROLES.PASSENGER,
  emailVerified: true,
};
const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@example.com",
  name: "Admin",
  role: ROLES.ADMIN,
  emailVerified: true,
};
const stationManager: CurrentUser = {
  id: "sm-1",
  email: "sm@example.com",
  name: "SM",
  role: ROLES.STATION_MANAGER,
  emailVerified: true,
};

function makeBooking(overrides: Record<string, unknown> = {}) {
  return {
    _id: "booking-1",
    userId: "user-a",
    status: "PENDING",
    paymentStatus: "PENDING",
    fromStationId: "station-1",
    toStationId: "station-2",
    seatReservationIds: [],
    ...overrides,
  };
}

beforeEach(() => {
  getStationScopeMock.mockResolvedValue(null);
  releaseSeatsMock.mockResolvedValue({ modifiedCount: 1 });
  deleteReservationsMock.mockResolvedValue({ deletedCount: 1 });
  claimForExpiryMock.mockResolvedValue(makeBooking({ status: "EXPIRED" }));
});

describe("booking read ownership", () => {
  it("forbids a passenger from reading another passenger's booking", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ userId: "user-b" }));
    await expect(bookingService.getById(passengerA, "booking-1")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("allows a passenger to read their own booking", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ userId: "user-a" }));
    await expect(bookingService.getById(passengerA, "booking-1")).resolves.toMatchObject({
      _id: "booking-1",
    });
  });

  it("allows an admin with BOOKING_READ_ALL to read any booking", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ userId: "user-b" }));
    await expect(bookingService.getById(admin, "booking-1")).resolves.toBeTruthy();
  });

  it("forbids a station manager from reading a booking outside their stations", async () => {
    getStationScopeMock.mockResolvedValue(["station-9"]);
    findByIdMock.mockResolvedValue(makeBooking({ userId: "user-b" }));
    await expect(bookingService.getById(stationManager, "booking-1")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("allows a station manager to read a booking touching their station", async () => {
    getStationScopeMock.mockResolvedValue(["station-2"]);
    findByIdMock.mockResolvedValue(makeBooking({ userId: "user-b" }));
    await expect(bookingService.getById(stationManager, "booking-1")).resolves.toBeTruthy();
  });

  it("does not let a passenger bypass list scoping with all=true", async () => {
    listMock.mockResolvedValue({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    await bookingService.list(passengerA, { page: 1, limit: 20, all: true });
    expect(listMock).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-a" }));
  });

  it("lets an admin list all bookings", async () => {
    listMock.mockResolvedValue({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    await bookingService.list(admin, { page: 1, limit: 20, all: true });
    expect(listMock).toHaveBeenCalledWith(expect.objectContaining({ userId: undefined }));
  });
});

describe("booking cancellation", () => {
  it("forbids cancelling another passenger's booking", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ userId: "user-b" }));
    await expect(bookingService.cancel(passengerA, "booking-1", {})).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("cancels an own pending booking through an atomic transition", async () => {
    findByIdMock.mockResolvedValue(makeBooking());
    transitionStatusMock.mockResolvedValue(makeBooking({ status: "CANCELLED" }));
    findReservationsMock.mockResolvedValue([]);

    await bookingService.cancel(passengerA, "booking-1", { reason: "test" });

    expect(transitionStatusMock).toHaveBeenCalledWith(
      "booking-1",
      ["PENDING"],
      expect.objectContaining({ $set: expect.objectContaining({ status: "CANCELLED" }) }),
    );
  });

  it("returns an already-final booking without transitioning again", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ status: "CANCELLED" }));
    await expect(bookingService.cancel(passengerA, "booking-1", {})).resolves.toMatchObject({
      status: "CANCELLED",
    });
    expect(transitionStatusMock).not.toHaveBeenCalled();
  });

  it("does not restore inventory when the reservations were already removed", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ seatReservationIds: ["res-1"] }));
    transitionStatusMock.mockResolvedValue(makeBooking({ seatReservationIds: ["res-1"] }));
    findReservationsMock.mockResolvedValue([
      { _id: "res-1", journeyInventoryId: "inventory-1", status: "HELD" },
    ]);
    deleteHeldReservationsMock.mockResolvedValue({ deletedCount: 0 });

    await bookingService.cancel(passengerA, "booking-1", {});

    expect(releaseSeatsMock).not.toHaveBeenCalled();
  });

  it("never asks to delete a reservation that is already confirmed", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ seatReservationIds: ["res-1", "res-2"] }));
    transitionStatusMock.mockResolvedValue(
      makeBooking({ seatReservationIds: ["res-1", "res-2"] }),
    );
    findReservationsMock.mockResolvedValue([
      { _id: "res-1", journeyInventoryId: "inventory-1", status: "HELD" },
      { _id: "res-2", journeyInventoryId: "inventory-1", status: "CONFIRMED" },
    ]);
    deleteHeldReservationsMock.mockResolvedValue({ deletedCount: 1 });

    await bookingService.cancel(passengerA, "booking-1", {});

    expect(deleteHeldReservationsMock).toHaveBeenCalledWith(["res-1"]);
  });

  it("restores inventory only for the holds actually deleted", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ seatReservationIds: ["res-1", "res-2"] }));
    transitionStatusMock.mockResolvedValue(
      makeBooking({ seatReservationIds: ["res-1", "res-2"] }),
    );
    findReservationsMock.mockResolvedValue([
      { _id: "res-1", journeyInventoryId: "inventory-1", status: "HELD" },
      { _id: "res-2", journeyInventoryId: "inventory-1", status: "HELD" },
    ]);
    // res-2 was confirmed concurrently, so the conditional delete removed only res-1.
    deleteHeldReservationsMock.mockResolvedValue({ deletedCount: 1 });

    await bookingService.cancel(passengerA, "booking-1", {});

    expect(deleteHeldReservationsMock).toHaveBeenCalledWith(["res-1", "res-2"]);
    expect(releaseSeatsMock).toHaveBeenCalledWith("inventory-1", 1);
  });
});

describe("expired hold cleanup", () => {
  const expiredHold = {
    _id: "res-1",
    journeyInventoryId: "inventory-1",
    bookingId: "booking-1",
    status: "HELD",
    expiresAt: new Date(0),
  };

  it("promotes expired holds of an already-confirmed booking instead of releasing inventory", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ status: "CONFIRMED" }));
    findExpiredHoldsMock.mockResolvedValue([expiredHold]);
    confirmForConfirmedBookingMock.mockResolvedValue({ modifiedCount: 1 });

    const released = await bookingService.cleanupExpiredHolds();

    expect(released).toBe(0);
    expect(confirmForConfirmedBookingMock).toHaveBeenCalledWith(["res-1"]);
    expect(deleteHeldReservationsMock).not.toHaveBeenCalled();
    expect(releaseSeatsMock).not.toHaveBeenCalled();
  });

  it("releases expired holds of an unpaid booking", async () => {
    findByIdMock.mockResolvedValue(makeBooking({ status: "PENDING" }));
    findExpiredHoldsMock.mockResolvedValue([expiredHold]);
    deleteHeldReservationsMock.mockResolvedValue({ deletedCount: 1 });

    const released = await bookingService.cleanupExpiredHolds();

    expect(released).toBe(1);
    expect(confirmForConfirmedBookingMock).not.toHaveBeenCalled();
    expect(deleteHeldReservationsMock).toHaveBeenCalledWith(["res-1"]);
    expect(releaseSeatsMock).toHaveBeenCalledWith("inventory-1", 1);
  });
});
