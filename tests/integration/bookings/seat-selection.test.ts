import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requirePermissionMock,
  scheduleFindByIdMock,
  routeFindByIdMock,
  coachListByTrainMock,
  coachFindByIdsMock,
  seatListByCoachMock,
  seatFindByIdsMock,
  trainFindByIdMock,
  stationFindByIdMock,
  findInventoryMock,
  listReservedSeatIdsMock,
  reserveInventorySeatsMock,
  releaseInventorySeatsMock,
  releasePendingHoldMock,
  finalizePendingHoldMock,
  createBookingMock,
  createPassengersMock,
  createSeatReservationsMock,
  updateBookingMock,
  deleteSeatReservationsByBookingIdMock,
  deletePassengersByIdsMock,
  deleteBookingMock,
  findExpiredHeldReservationsMock,
  deleteHeldSeatReservationsByIdsMock,
  findByUserIdempotencyKeyMock,
  findPassengersByIdsMock,
  findSeatReservationsByIdsMock,
  calculateFareMock,
} = vi.hoisted(() => ({
  requirePermissionMock: vi.fn(),
  scheduleFindByIdMock: vi.fn(),
  routeFindByIdMock: vi.fn(),
  coachListByTrainMock: vi.fn(),
  coachFindByIdsMock: vi.fn(),
  seatListByCoachMock: vi.fn(),
  seatFindByIdsMock: vi.fn(),
  trainFindByIdMock: vi.fn(),
  stationFindByIdMock: vi.fn(),
  findInventoryMock: vi.fn(),
  listReservedSeatIdsMock: vi.fn(),
  reserveInventorySeatsMock: vi.fn(),
  releaseInventorySeatsMock: vi.fn(),
  releasePendingHoldMock: vi.fn(),
  finalizePendingHoldMock: vi.fn(),
  createBookingMock: vi.fn(),
  createPassengersMock: vi.fn(),
  createSeatReservationsMock: vi.fn(),
  updateBookingMock: vi.fn(),
  deleteSeatReservationsByBookingIdMock: vi.fn(),
  deletePassengersByIdsMock: vi.fn(),
  deleteBookingMock: vi.fn(),
  findExpiredHeldReservationsMock: vi.fn(),
  deleteHeldSeatReservationsByIdsMock: vi.fn(),
  findByUserIdempotencyKeyMock: vi.fn(),
  findPassengersByIdsMock: vi.fn(),
  findSeatReservationsByIdsMock: vi.fn(),
  calculateFareMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requirePermission: requirePermissionMock,
  getStationScopeIds: vi.fn(),
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: { findById: scheduleFindByIdMock },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: { findById: routeFindByIdMock },
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: {
    listByTrain: coachListByTrainMock,
    findByIds: coachFindByIdsMock,
  },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: {
    listByCoach: seatListByCoachMock,
    findByIds: seatFindByIdsMock,
  },
}));
vi.mock("@/repositories/train.repository", () => ({
  trainRepository: { findById: trainFindByIdMock },
}));
vi.mock("@/repositories/station.repository", () => ({
  stationRepository: { findById: stationFindByIdMock },
}));
vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    findInventory: findInventoryMock,
    listReservedSeatIds: listReservedSeatIdsMock,
    reserveInventorySeats: reserveInventorySeatsMock,
    releaseInventorySeats: releaseInventorySeatsMock,
    releasePendingHold: releasePendingHoldMock,
    finalizePendingHold: finalizePendingHoldMock,
    create: createBookingMock,
    createPassengers: createPassengersMock,
    createSeatReservations: createSeatReservationsMock,
    completeBookingCreation: updateBookingMock,
    deleteSeatReservationsByBookingId: deleteSeatReservationsByBookingIdMock,
    deletePassengersByBookingId: deletePassengersByIdsMock,
    deleteHoldingById: deleteBookingMock,
    findExpiredHeldReservations: findExpiredHeldReservationsMock,
    deleteHeldSeatReservationsByIds: deleteHeldSeatReservationsByIdsMock,
    findByUserIdempotencyKey: findByUserIdempotencyKeyMock,
    findPassengersByIds: findPassengersByIdsMock,
    findSeatReservationsByIds: findSeatReservationsByIdsMock,
  },
}));
vi.mock("@/services/fare-rule.service", () => ({
  fareRuleService: { calculateFare: calculateFareMock },
}));

import { NextRequest } from "next/server";
import { ConflictError, ValidationError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { ROLES } from "@/config/roles.config";
import { bookingService } from "@/services/booking.service";
import { POST as createBookingRoute } from "@/app/api/v1/bookings/route";
import { bookingRequestFingerprint } from "@/utils/booking-fingerprint";
import type { CreateBookingInput } from "@/validations/booking.schema";

const SCHEDULE_ID = "64b7f0c2a1b2c3d4e5f60718";
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60719";
const ROUTE_ID = "64b7f0c2a1b2c3d4e5f6071a";
const INVENTORY_ID = "64b7f0c2a1b2c3d4e5f6071b";
const BOOKING_ID = "64b7f0c2a1b2c3d4e5f6071c";
const COACH_ID = "64b7f0c2a1b2c3d4e5f6071d";
const FROM_STATION = "64b7f0c2a1b2c3d4e5f6071e";
const TO_STATION = "64b7f0c2a1b2c3d4e5f6071f";
const SEAT_1 = "64b7f0c2a1b2c3d4e5f60720";
const SEAT_2 = "64b7f0c2a1b2c3d4e5f60721";
const SEAT_3 = "64b7f0c2a1b2c3d4e5f60722";
const SEAT_OTHER = "64b7f0c2a1b2c3d4e5f60723";
const EXPIRY = new Date("2030-01-01T04:10:00.000Z");

const user: CurrentUser = {
  id: "user-a",
  email: "a@example.com",
  name: "A",
  role: ROLES.PASSENGER,
  emailVerified: true,
};

const schedule = {
  _id: SCHEDULE_ID,
  trainId: TRAIN_ID,
  routeId: ROUTE_ID,
  departureAt: new Date("2030-01-01T04:00:00.000Z"),
  arrivalAt: new Date("2030-01-01T10:00:00.000Z"),
  status: "SCHEDULED",
  fareMultiplier: 1,
  isActive: true,
};

const route = {
  _id: ROUTE_ID,
  name: "Dhaka - Chattogram",
  code: "DAC-CTG",
  stops: [
    { stationId: FROM_STATION, sequence: 1, distanceKm: 0 },
    { stationId: TO_STATION, sequence: 2, distanceKm: 120 },
  ],
};

const coaches = [
  {
    _id: COACH_ID,
    trainId: TRAIN_ID,
    code: "C1",
    coachType: "AC_CHAIR",
    capacity: 4,
    order: 1,
    isActive: true,
  },
];

const seats = [
  { _id: SEAT_1, coachId: COACH_ID, seatNumber: "1", order: 1, isActive: true },
  { _id: SEAT_2, coachId: COACH_ID, seatNumber: "2", order: 2, isActive: true },
  { _id: SEAT_3, coachId: COACH_ID, seatNumber: "3", order: 3, isActive: true },
];

const train = {
  _id: TRAIN_ID,
  name: "Suborno Express",
  code: "SUBORNO",
  trainType: "INTERCITY",
  isActive: true,
  status: "ACTIVE",
};

const inventory = {
  _id: INVENTORY_ID,
  scheduleId: SCHEDULE_ID,
  journeyDate: new Date("2029-12-31T18:00:00.000Z"),
  totalSeats: 80,
  availableSeats: 80,
  status: "OPEN",
};

const existingBooking = {
  _id: BOOKING_ID,
  reference: "RB-EXISTING",
  scheduleId: SCHEDULE_ID,
  journeyDate: new Date("2029-12-31T18:00:00.000Z"),
  fromStationId: FROM_STATION,
  toStationId: TO_STATION,
  passengerIds: ["passenger-1", "passenger-2"],
  seatReservationIds: [],
  status: "PENDING",
  paymentStatus: "PENDING",
  totalAmount: 900,
  expiresAt: EXPIRY,
};

function passenger(name: string) {
  return { name, age: 30, gender: "MALE" as const };
}

const baseInput = {
  scheduleId: SCHEDULE_ID,
  journeyDate: "2030-01-01",
  fromStationId: FROM_STATION,
  toStationId: TO_STATION,
  passengers: [passenger("Rahim"), passenger("Karim")],
  contactName: "Contact Person",
  contactPhone: "01712345678",
};

const BASE_FINGERPRINT = bookingRequestFingerprint(baseInput);

let storedPassengers: Record<string, unknown>[] = [];
let storedReservations: Record<string, unknown>[] = [];

beforeEach(() => {
  for (const mock of [
    requirePermissionMock,
    scheduleFindByIdMock,
    routeFindByIdMock,
    coachListByTrainMock,
    coachFindByIdsMock,
    seatListByCoachMock,
    seatFindByIdsMock,
    trainFindByIdMock,
    stationFindByIdMock,
    findInventoryMock,
    listReservedSeatIdsMock,
    reserveInventorySeatsMock,
    releaseInventorySeatsMock,
    releasePendingHoldMock,
    finalizePendingHoldMock,
    createBookingMock,
    createPassengersMock,
    createSeatReservationsMock,
    updateBookingMock,
    deleteSeatReservationsByBookingIdMock,
    deletePassengersByIdsMock,
    deleteBookingMock,
    findExpiredHeldReservationsMock,
    deleteHeldSeatReservationsByIdsMock,
    findByUserIdempotencyKeyMock,
    findPassengersByIdsMock,
    findSeatReservationsByIdsMock,
    calculateFareMock,
  ]) {
    mock.mockReset();
  }

  storedPassengers = [];
  storedReservations = [];

  requirePermissionMock.mockResolvedValue(user);
  scheduleFindByIdMock.mockResolvedValue(schedule);
  routeFindByIdMock.mockResolvedValue(route);
  coachListByTrainMock.mockResolvedValue(coaches);
  coachFindByIdsMock.mockResolvedValue(coaches);
  seatListByCoachMock.mockResolvedValue(seats);
  seatFindByIdsMock.mockImplementation(async (ids: string[]) =>
    seats.filter((seat) => ids.includes(seat._id)),
  );
  trainFindByIdMock.mockResolvedValue(train);
  stationFindByIdMock.mockImplementation(async (id: string) => ({
    _id: id,
    name: id === FROM_STATION ? "Dhaka" : "Chattogram",
    code: id === FROM_STATION ? "DAC" : "CTG",
  }));
  findInventoryMock.mockResolvedValue(inventory);
  listReservedSeatIdsMock.mockResolvedValue([]);
  reserveInventorySeatsMock.mockResolvedValue(true);
  releaseInventorySeatsMock.mockResolvedValue({ modifiedCount: 1 });
  releasePendingHoldMock.mockResolvedValue({ modifiedCount: 1 });
  finalizePendingHoldMock.mockResolvedValue({ modifiedCount: 1 });
  createBookingMock.mockImplementation(async (data: Record<string, unknown>) => ({
    _id: BOOKING_ID,
    reference: "RB-TEST",
    status: "PENDING",
    paymentStatus: "PENDING",
    totalAmount: 900,
    expiresAt: EXPIRY,
    ...data,
  }));
  createPassengersMock.mockImplementation(async (docs: Record<string, unknown>[]) => {
    storedPassengers = docs.map((doc, index) => ({
      _id: `passenger-${index + 1}`,
      ...doc,
    }));
    return storedPassengers;
  });
  createSeatReservationsMock.mockImplementation(
    async (docs: Record<string, unknown>[]) => {
      storedReservations = docs.map((doc, index) => ({
        _id: `reservation-${index + 1}`,
        ...doc,
      }));
      return storedReservations;
    },
  );
  findPassengersByIdsMock.mockImplementation(async (ids: string[]) =>
    storedPassengers.filter((item) => ids.includes(String(item._id))),
  );
  findSeatReservationsByIdsMock.mockImplementation(async (ids: string[]) =>
    storedReservations.filter((item) => ids.includes(String(item._id))),
  );
  updateBookingMock.mockImplementation(async (id: string, update: { $set: object }) => ({
    _id: id,
    reference: "RB-TEST",
    scheduleId: SCHEDULE_ID,
    journeyDate: inventory.journeyDate,
    fromStationId: FROM_STATION,
    toStationId: TO_STATION,
    contactName: "Contact Person",
    contactPhone: "01712345678",
    totalAmount: 900,
    status: "PENDING",
    paymentStatus: "PENDING",
    expiresAt: EXPIRY,
    ...update.$set,
  }));
  deleteSeatReservationsByBookingIdMock.mockResolvedValue({ deletedCount: 1 });
  deletePassengersByIdsMock.mockResolvedValue({ deletedCount: 2 });
  deleteBookingMock.mockResolvedValue({ _id: BOOKING_ID });
  findExpiredHeldReservationsMock.mockResolvedValue([]);
  deleteHeldSeatReservationsByIdsMock.mockResolvedValue({ deletedCount: 0 });
  findByUserIdempotencyKeyMock.mockResolvedValue(null);
  calculateFareMock.mockResolvedValue({
    perPassenger: 450,
    totalAmount: 450,
    currency: "BDT",
    fareRuleId: "rule-1",
    baseAmount: 400,
    reservationCharge: 20,
    vatPercent: 0,
    multiplier: 1,
    fareSource: "FARE_RULE",
  });
});

describe("selected-seat booking", () => {
  it("holds the exact seats the passenger selected", async () => {
    const result = await bookingService.create(user, {
      ...baseInput,
      selectedSeatIds: [SEAT_1, SEAT_2],
    });

    expect(createPassengersMock).toHaveBeenCalledWith([
      expect.objectContaining({ seatId: SEAT_1, seatNumber: "1" }),
      expect.objectContaining({ seatId: SEAT_2, seatNumber: "2" }),
    ]);
    expect(createSeatReservationsMock).toHaveBeenCalledWith([
      expect.objectContaining({
        seatId: SEAT_1,
        journeyInventoryId: INVENTORY_ID,
        status: "HELD",
      }),
      expect.objectContaining({
        seatId: SEAT_2,
        journeyInventoryId: INVENTORY_ID,
        status: "HELD",
      }),
    ]);
    expect(calculateFareMock).toHaveBeenCalledTimes(2);
    expect(calculateFareMock).toHaveBeenCalledWith(
      expect.objectContaining({
        distanceKm: 120,
        passengerCount: 1,
        coachType: "AC_CHAIR",
        coachBaseFare: null,
        fareMultiplier: 1,
      }),
    );
    expect(reserveInventorySeatsMock).toHaveBeenCalledWith(
      INVENTORY_ID,
      2,
      expect.any(String),
    );
    expect(result).toMatchObject({
      reference: "RB-TEST",
      status: "PENDING",
      paymentStatus: "PENDING",
      passengerCount: 2,
      totalAmount: 900,
    });
    expect(result.train).toMatchObject({ name: "Suborno Express" });
    expect(result.route).toMatchObject({ name: "Dhaka - Chattogram" });
    expect(result.seatAssignments).toHaveLength(2);
    expect(result.seatAssignments[0]).toMatchObject({
      seatNumber: "1",
      coachCode: "C1",
      coachType: "AC_CHAIR",
    });
  });

  it("prices mixed-class seats independently and snapshots each fare", async () => {
    const COACH_2 = "64b7f0c2a1b2c3d4e5f60730";
    coachListByTrainMock.mockResolvedValueOnce([
      { ...coaches[0], baseFare: 800 },
      {
        ...coaches[0],
        _id: COACH_2,
        code: "D2",
        coachType: "SLEEPER",
        baseFare: 1200,
      },
    ]);
    seatListByCoachMock.mockImplementation(async (id: string) =>
      id === COACH_ID
        ? [seats[0]]
        : [{ _id: SEAT_OTHER, coachId: COACH_2, seatNumber: "9", order: 1, isActive: true }],
    );
    calculateFareMock.mockImplementation(
      async (input: { coachBaseFare?: number | null }) => ({
        perPassenger: input.coachBaseFare ?? 0,
        totalAmount: input.coachBaseFare ?? 0,
        currency: "BDT",
        fareRuleId: null,
        baseAmount: input.coachBaseFare ?? 0,
        reservationCharge: 0,
        vatPercent: 0,
        multiplier: 1,
        fareSource: "COACH_BASE_FARE",
      }),
    );

    await bookingService.create(user, {
      ...baseInput,
      passengers: [passenger("Rahim"), passenger("Karim")],
      selectedSeatIds: [SEAT_1, SEAT_OTHER],
    });

    expect(calculateFareMock).toHaveBeenCalledTimes(2);
    const [data] = createBookingMock.mock.calls[0];
    expect(data.totalAmount).toBe(2000);
    expect(data.fareSnapshot).toEqual([
      expect.objectContaining({
        seatId: SEAT_1,
        coachCode: "C1",
        coachType: "AC_CHAIR",
        perSeatAmount: 800,
        fareSource: "COACH_BASE_FARE",
      }),
      expect.objectContaining({
        seatId: SEAT_OTHER,
        coachCode: "D2",
        coachType: "SLEEPER",
        perSeatAmount: 1200,
        fareSource: "COACH_BASE_FARE",
      }),
    ]);
  });

  it("keeps the automatic allocation when no seats are selected", async () => {
    const result = await bookingService.create(user, baseInput);

    expect(createPassengersMock).toHaveBeenCalledWith([
      expect.objectContaining({ seatNumber: "1" }),
      expect.objectContaining({ seatNumber: "2" }),
    ]);
    expect(result.seatAssignments.map((assignment) => assignment.seatNumber)).toEqual([
      "1",
      "2",
    ]);
  });

  it("never marks a booking confirmed without payment", async () => {
    const result = await bookingService.create(user, {
      ...baseInput,
      selectedSeatIds: [SEAT_1, SEAT_2],
    });

    expect(result).toMatchObject({ status: "PENDING", paymentStatus: "PENDING" });
  });
});

describe("selected-seat validation", () => {
  it("rejects a seat count that differs from the passenger count", async () => {
    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1] }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(createBookingMock).not.toHaveBeenCalled();
  });

  it("rejects duplicate selected seats", async () => {
    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_1] }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a seat that does not belong to the selected train", async () => {
    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_OTHER] }),
    ).rejects.toThrow(/not available on this train/);
  });

  it("rejects seats excluded because their coach or seat is inactive", async () => {
    seatListByCoachMock.mockResolvedValueOnce([seats[0]]);
    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_2] }),
    ).rejects.toThrow(/not available on this train/);

    coachListByTrainMock.mockResolvedValueOnce([]);
    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_2] }),
    ).rejects.toThrow(/No seats are configured/);
  });

  it("rejects an already HELD or CONFIRMED seat", async () => {
    listReservedSeatIdsMock.mockResolvedValueOnce([SEAT_1]);
    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_2] }),
    ).rejects.toBeInstanceOf(ConflictError);

    listReservedSeatIdsMock.mockResolvedValueOnce([SEAT_2]);
    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_2] }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("lets the expiry sweep free an expired reservation for reuse", async () => {
    findExpiredHeldReservationsMock.mockResolvedValueOnce([
      {
        _id: "expired-1",
        journeyInventoryId: INVENTORY_ID,
        status: "HELD",
        expiresAt: new Date(0),
      },
    ]);
    deleteHeldSeatReservationsByIdsMock.mockResolvedValueOnce({ deletedCount: 1 });

    await bookingService.create(user, {
      ...baseInput,
      selectedSeatIds: [SEAT_1, SEAT_2],
    });

    expect(deleteHeldSeatReservationsByIdsMock).toHaveBeenCalledWith(["expired-1"]);
    expect(releaseInventorySeatsMock).toHaveBeenCalledWith(INVENTORY_ID, 1);
    expect(createBookingMock).toHaveBeenCalled();
  });
});

describe("concurrency and compensation", () => {
  it("loses a concurrent seat race safely and compensates", async () => {
    createSeatReservationsMock.mockRejectedValueOnce(
      Object.assign(new Error("duplicate"), { code: 11000 }),
    );

    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_2] }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(deleteSeatReservationsByBookingIdMock).toHaveBeenCalledWith(BOOKING_ID);
    expect(deletePassengersByIdsMock).toHaveBeenCalled();
    expect(deleteBookingMock).toHaveBeenCalledWith(BOOKING_ID);
    expect(releasePendingHoldMock).toHaveBeenCalledWith(INVENTORY_ID, expect.any(String));
  });

  it("does not create a booking when inventory cannot be reserved", async () => {
    reserveInventorySeatsMock.mockResolvedValueOnce(false);

    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_2] }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(createBookingMock).not.toHaveBeenCalled();
  });

  it("compensates a partial failure after the booking was created", async () => {
    createPassengersMock.mockRejectedValueOnce(new Error("database down"));

    await expect(
      bookingService.create(user, { ...baseInput, selectedSeatIds: [SEAT_1, SEAT_2] }),
    ).rejects.toThrow("database down");

    expect(deleteSeatReservationsByBookingIdMock).toHaveBeenCalledWith(BOOKING_ID);
    expect(deleteBookingMock).toHaveBeenCalledWith(BOOKING_ID);
    expect(releasePendingHoldMock).toHaveBeenCalledWith(INVENTORY_ID, expect.any(String));
  });
});

describe("idempotent booking creation", () => {
  const key = "booking-key-12345";
  const fingerprintedBooking = {
    ...existingBooking,
    idempotencyFingerprint: BASE_FINGERPRINT,
  };

  it("stores the request fingerprint with the booking", async () => {
    await bookingService.create(user, baseInput, { idempotencyKey: key });

    expect(createBookingMock).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: key,
        idempotencyFingerprint: BASE_FINGERPRINT,
      }),
    );
  });

  it("returns the original booking for the same key and identical payload", async () => {
    findByUserIdempotencyKeyMock.mockResolvedValueOnce(fingerprintedBooking);

    const result = await bookingService.create(user, baseInput, { idempotencyKey: key });

    expect(result.reference).toBe("RB-EXISTING");
    expect(result.passengerCount).toBe(2);
    expect((result as { fareSnapshot?: unknown }).fareSnapshot).toBeUndefined();
    expect(reserveInventorySeatsMock).not.toHaveBeenCalled();
    expect(createBookingMock).not.toHaveBeenCalled();
  });

  it("replays the original total and fare snapshot without recalculating", async () => {
    const snapshot = [
      {
        seatId: SEAT_1,
        coachId: COACH_ID,
        coachCode: "C1",
        coachType: "AC_CHAIR",
        baseAmount: 800,
        reservationCharge: 0,
        vatPercent: 0,
        multiplier: 1,
        perSeatAmount: 800,
        fareRuleId: null,
        fareSource: "COACH_BASE_FARE",
        calculatedAt: new Date("2026-12-01T00:00:00.000Z"),
      },
    ];
    findByUserIdempotencyKeyMock.mockResolvedValueOnce({
      ...fingerprintedBooking,
      totalAmount: 800,
      fareSnapshot: snapshot,
    });
    calculateFareMock.mockResolvedValue({
      perPassenger: 999,
      totalAmount: 999,
      currency: "BDT",
      fareRuleId: "rule-new",
      baseAmount: 999,
      reservationCharge: 0,
      vatPercent: 0,
      multiplier: 1,
      fareSource: "FARE_RULE",
    });

    const result = await bookingService.create(user, baseInput, {
      idempotencyKey: key,
    });

    expect(calculateFareMock).not.toHaveBeenCalled();
    expect(result.totalAmount).toBe(800);
    expect((result as { fareSnapshot?: unknown }).fareSnapshot).toEqual(snapshot);
  });

  const mismatchedRequests: Array<[string, Partial<CreateBookingInput>]> = [
    [
      "passenger names",
      {
        passengers: [
          { ...baseInput.passengers[0], name: "Different" },
          baseInput.passengers[1],
        ],
      },
    ],
    ["selected seats", { selectedSeatIds: [SEAT_1, SEAT_2] }],
    [
      "passenger details",
      {
        passengers: [
          { ...baseInput.passengers[0], age: 31 },
          baseInput.passengers[1],
        ],
      },
    ],
    ["contact information", { contactPhone: "01812345678" }],
  ];

  it.each(mismatchedRequests)(
    "rejects the same key with different %s",
    async (_label, overrides) => {
      findByUserIdempotencyKeyMock.mockResolvedValueOnce(fingerprintedBooking);

      await expect(
        bookingService.create(user, { ...baseInput, ...overrides }, { idempotencyKey: key }),
      ).rejects.toBeInstanceOf(ConflictError);
      expect(createBookingMock).not.toHaveBeenCalled();
    },
  );

  it("keeps the previous comparison for legacy bookings without a fingerprint", async () => {
    findByUserIdempotencyKeyMock.mockResolvedValueOnce(existingBooking);

    const result = await bookingService.create(user, baseInput, { idempotencyKey: key });

    expect(result.reference).toBe("RB-EXISTING");
    expect(reserveInventorySeatsMock).not.toHaveBeenCalled();
    expect(createBookingMock).not.toHaveBeenCalled();
  });

  it("rejects reusing a key for a different request", async () => {
    findByUserIdempotencyKeyMock.mockResolvedValueOnce({
      ...existingBooking,
      journeyDate: new Date("2030-01-01T18:00:00.000Z"), // 2030-01-02 Dhaka
    });

    await expect(
      bookingService.create(user, baseInput, { idempotencyKey: key }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("recovers when a concurrent request wins the idempotency index", async () => {
    findByUserIdempotencyKeyMock
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(fingerprintedBooking);
    createBookingMock.mockRejectedValueOnce(
      Object.assign(new Error("duplicate"), {
        code: 11000,
        keyPattern: { userId: 1, idempotencyKey: 1 },
      }),
    );

    const result = await bookingService.create(user, baseInput, { idempotencyKey: key });

    expect(result.reference).toBe("RB-EXISTING");
    expect(createBookingMock).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: key,
        idempotencyFingerprint: BASE_FINGERPRINT,
      }),
    );
    expect(releasePendingHoldMock).toHaveBeenCalledWith(INVENTORY_ID, expect.any(String));
  });
});

describe("booking route idempotency header", () => {
  function request(headers: Record<string, string>) {
    return new NextRequest("http://localhost/api/v1/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({
        ...baseInput,
        selectedSeatIds: [SEAT_1, SEAT_2],
      }),
    });
  }

  it("passes a validated Idempotency-Key to the service", async () => {
    const response = await createBookingRoute(
      request({ "idempotency-key": "route-key-12345" }),
    );

    expect(response.status).toBe(201);
    expect(findByUserIdempotencyKeyMock).toHaveBeenCalledWith(user.id, "route-key-12345");
  });

  it("rejects an invalid Idempotency-Key before touching the service", async () => {
    const response = await createBookingRoute(request({ "idempotency-key": "short" }));

    expect(response.status).toBe(422);
    expect(findByUserIdempotencyKeyMock).not.toHaveBeenCalled();
  });
});
