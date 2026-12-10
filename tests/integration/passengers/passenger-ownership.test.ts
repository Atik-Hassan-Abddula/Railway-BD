import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";

const {
  findByIdForUserMock,
  findPassengerByIdMock,
  createPassengersMock,
  updatePassengerMock,
  deletePassengerMock,
} = vi.hoisted(() => ({
  findByIdForUserMock: vi.fn(),
  findPassengerByIdMock: vi.fn(),
  createPassengersMock: vi.fn(),
  updatePassengerMock: vi.fn(),
  deletePassengerMock: vi.fn(),
}));

vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    findByIdForUser: findByIdForUserMock,
    findPassengerById: findPassengerByIdMock,
    createPassengers: createPassengersMock,
    updatePassenger: updatePassengerMock,
    deletePassenger: deletePassengerMock,
  },
}));

import { ConflictError, NotFoundError } from "@/lib/api-error";
import { passengerService } from "@/services/passenger.service";

const userId = "user-a";
const bookingId = "64b7f0c2a1b2c3d4e5f60718";

const passengerInput = {
  name: "Test Passenger",
  age: 30,
  gender: "MALE" as const,
};

beforeEach(() => {
  createPassengersMock.mockResolvedValue([{ _id: "passenger-1" }]);
  updatePassengerMock.mockResolvedValue({ _id: "passenger-1" });
});

describe("passenger creation ownership", () => {
  it("rejects attaching to another user's booking", async () => {
    findByIdForUserMock.mockResolvedValue(null);
    await expect(
      passengerService.create(userId, { ...passengerInput, bookingId }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(createPassengersMock).not.toHaveBeenCalled();
  });

  it("rejects attaching to a non-pending booking", async () => {
    findByIdForUserMock.mockResolvedValue({ _id: bookingId, status: "CONFIRMED" });
    await expect(
      passengerService.create(userId, { ...passengerInput, bookingId }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("attaches to an own pending booking with the server-side user id", async () => {
    findByIdForUserMock.mockResolvedValue({ _id: bookingId, status: "PENDING" });
    await passengerService.create(userId, { ...passengerInput, bookingId });

    const [docs] = createPassengersMock.mock.calls[0];
    expect(docs[0].userId).toBe(userId);
    expect(docs[0].bookingId).toBeInstanceOf(Types.ObjectId);
  });
});

describe("passenger modification ownership", () => {
  it("hides another user's passenger", async () => {
    findPassengerByIdMock.mockResolvedValue({ _id: "passenger-1", userId: "user-b" });
    await expect(
      passengerService.update(userId, "passenger-1", { name: "Hijacked" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects edits while the attached booking is not pending", async () => {
    findPassengerByIdMock.mockResolvedValue({
      _id: "passenger-1",
      userId,
      bookingId,
    });
    findByIdForUserMock.mockResolvedValue({ _id: bookingId, status: "CONFIRMED" });

    await expect(
      passengerService.update(userId, "passenger-1", { name: "Changed" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("rejects moving an attached passenger to another booking", async () => {
    findPassengerByIdMock.mockResolvedValue({
      _id: "passenger-1",
      userId,
      bookingId,
    });
    findByIdForUserMock.mockResolvedValue({ _id: bookingId, status: "PENDING" });

    await expect(
      passengerService.update(userId, "passenger-1", { bookingId: "64b7f0c2a1b2c3d4e5f60719" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("refuses to delete a passenger attached to a booking", async () => {
    findPassengerByIdMock.mockResolvedValue({ _id: "passenger-1", userId, bookingId });
    await expect(passengerService.remove(userId, "passenger-1")).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(deletePassengerMock).not.toHaveBeenCalled();
  });

  it("deletes an unattached own passenger", async () => {
    findPassengerByIdMock.mockResolvedValue({ _id: "passenger-1", userId });
    deletePassengerMock.mockResolvedValue({ _id: "passenger-1" });

    await passengerService.remove(userId, "passenger-1");
    expect(deletePassengerMock).toHaveBeenCalledWith("passenger-1");
  });
});
