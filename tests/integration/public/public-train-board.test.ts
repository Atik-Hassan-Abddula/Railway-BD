import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  stationFindByIdsMock,
  routeFindByStationPairMock,
  routeFindByIdsMock,
  routeFindByIdMock,
  scheduleListPublicBoardMock,
  scheduleFindByIdMock,
  trainFindActiveIdsMock,
  trainFindIdsBySearchMock,
  trainFindByIdsMock,
  trainFindByIdMock,
  inventoryFindByScheduleIdsAndDateMock,
  inventoryFindByScheduleAndDateMock,
  calculateFareMock,
  coachListByTrainMock,
  seatListByCoachMock,
  activeSeatReservationsMock,
} = vi.hoisted(() => ({
  stationFindByIdsMock: vi.fn(),
  routeFindByStationPairMock: vi.fn(),
  routeFindByIdsMock: vi.fn(),
  routeFindByIdMock: vi.fn(),
  scheduleListPublicBoardMock: vi.fn(),
  scheduleFindByIdMock: vi.fn(),
  trainFindActiveIdsMock: vi.fn(),
  trainFindIdsBySearchMock: vi.fn(),
  trainFindByIdsMock: vi.fn(),
  trainFindByIdMock: vi.fn(),
  inventoryFindByScheduleIdsAndDateMock: vi.fn(),
  inventoryFindByScheduleAndDateMock: vi.fn(),
  calculateFareMock: vi.fn(),
  coachListByTrainMock: vi.fn(),
  seatListByCoachMock: vi.fn(),
  activeSeatReservationsMock: vi.fn(),
}));

vi.mock("@/repositories/station.repository", () => ({
  stationRepository: { findByIds: stationFindByIdsMock },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: {
    findByStationPair: routeFindByStationPairMock,
    findByIds: routeFindByIdsMock,
    findById: routeFindByIdMock,
  },
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: {
    listPublicBoard: scheduleListPublicBoardMock,
    findById: scheduleFindByIdMock,
  },
}));
vi.mock("@/repositories/train.repository", () => ({
  trainRepository: {
    findActiveIds: trainFindActiveIdsMock,
    findIdsBySearch: trainFindIdsBySearchMock,
    findByIds: trainFindByIdsMock,
    findById: trainFindByIdMock,
  },
}));
vi.mock("@/repositories/journey-inventory.repository", () => ({
  journeyInventoryRepository: {
    findByScheduleIdsAndDate: inventoryFindByScheduleIdsAndDateMock,
    findByScheduleAndDate: inventoryFindByScheduleAndDateMock,
  },
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: { listByTrain: coachListByTrainMock },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: { listByCoach: seatListByCoachMock },
}));
vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: { listActiveSeatReservations: activeSeatReservationsMock },
}));
vi.mock("@/services/fare-rule.service", () => ({
  fareRuleService: { calculateFare: calculateFareMock },
}));

import { NextRequest } from "next/server";
import { publicSearchService } from "@/services/public-search.service";
import { GET as getBoard } from "@/app/api/v1/public/train-schedules/route";
import { GET as getDetails } from "@/app/api/v1/public/train-schedules/[id]/route";
import { ValidationError } from "@/lib/api-error";

const FROM_ID = "64b7f0c2a1b2c3d4e5f60718";
const TO_ID = "64b7f0c2a1b2c3d4e5f60719";
const MID_ID = "64b7f0c2a1b2c3d4e5f6071e";
const ROUTE_ID = "64b7f0c2a1b2c3d4e5f6071a";
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f6071b";
const SCHEDULE_ID = "64b7f0c2a1b2c3d4e5f6071c";
const INVENTORY_ID = "64b7f0c2a1b2c3d4e5f6071d";
const COACH_ID = "64b7f0c2a1b2c3d4e5f6071f";
const SEAT_1 = "64b7f0c2a1b2c3d4e5f60720";
const SEAT_2 = "64b7f0c2a1b2c3d4e5f60721";

const stations = [
  { _id: FROM_ID, code: "DAC", name: "Dhaka", isActive: true },
  { _id: MID_ID, code: "NAR", name: "Narsingdi", isActive: true },
  { _id: TO_ID, code: "CTG", name: "Chattogram", isActive: true },
];

const route = {
  _id: ROUTE_ID,
  name: "Dhaka - Chattogram",
  code: "DAC-CTG",
  isActive: true,
  totalDistanceKm: 120,
  stops: [
    {
      stationId: FROM_ID,
      sequence: 1,
      distanceKm: 0,
      arrivalOffsetMinutes: 0,
      departureOffsetMinutes: 0,
    },
    {
      stationId: MID_ID,
      sequence: 2,
      distanceKm: 60,
      arrivalOffsetMinutes: 60,
      departureOffsetMinutes: 65,
    },
    {
      stationId: TO_ID,
      sequence: 3,
      distanceKm: 120,
      arrivalOffsetMinutes: 120,
      departureOffsetMinutes: 125,
    },
  ],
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

const train = {
  _id: TRAIN_ID,
  code: "SUBORNO",
  name: "Suborno Express",
  trainType: "INTERCITY",
  isActive: true,
  status: "ACTIVE",
};

const inventory = {
  _id: INVENTORY_ID,
  scheduleId: SCHEDULE_ID,
  journeyDate: new Date("2029-12-31T18:00:00.000Z"),
  totalSeats: 80,
  availableSeats: 12,
  status: "OPEN",
};

const meta = { page: 1, limit: 20, total: 1, totalPages: 1 };

beforeEach(() => {
  for (const mock of [
    stationFindByIdsMock,
    routeFindByStationPairMock,
    routeFindByIdsMock,
    routeFindByIdMock,
    scheduleListPublicBoardMock,
    scheduleFindByIdMock,
    trainFindActiveIdsMock,
    trainFindIdsBySearchMock,
    trainFindByIdsMock,
    trainFindByIdMock,
    inventoryFindByScheduleIdsAndDateMock,
    inventoryFindByScheduleAndDateMock,
    calculateFareMock,
    coachListByTrainMock,
    seatListByCoachMock,
    activeSeatReservationsMock,
  ]) {
    mock.mockReset();
  }

  stationFindByIdsMock.mockResolvedValue(stations);
  routeFindByStationPairMock.mockResolvedValue([route]);
  routeFindByIdsMock.mockResolvedValue([route]);
  routeFindByIdMock.mockResolvedValue(route);
  scheduleListPublicBoardMock.mockResolvedValue({ items: [schedule], meta });
  scheduleFindByIdMock.mockResolvedValue(schedule);
  trainFindActiveIdsMock.mockResolvedValue([TRAIN_ID]);
  trainFindIdsBySearchMock.mockResolvedValue([TRAIN_ID]);
  trainFindByIdsMock.mockResolvedValue([train]);
  trainFindByIdMock.mockResolvedValue(train);
  inventoryFindByScheduleIdsAndDateMock.mockResolvedValue([inventory]);
  inventoryFindByScheduleAndDateMock.mockResolvedValue(inventory);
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
  coachListByTrainMock.mockResolvedValue([
    {
      _id: COACH_ID,
      code: "C1",
      coachType: "AC_CHAIR",
      capacity: 2,
      isActive: true,
    },
  ]);
  seatListByCoachMock.mockResolvedValue([
    { _id: SEAT_1, seatNumber: "1", seatType: "WINDOW", isActive: true },
    { _id: SEAT_2, seatNumber: "2", seatType: "AISLE", isActive: true },
  ]);
  activeSeatReservationsMock.mockResolvedValue([
    { seatId: SEAT_2, status: "HELD" },
  ]);
});

describe("public all-trains board", () => {
  it("serves real schedule projections without a session", async () => {
    const response = await getBoard(
      new NextRequest(
        "http://localhost/api/v1/public/train-schedules?date=2030-01-01",
      ),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data[0]).toMatchObject({
      scheduleId: SCHEDULE_ID,
      journeyDate: "2030-01-01",
      train: { name: "Suborno Express", code: "SUBORNO" },
      origin: { station: { name: "Dhaka" } },
      destination: { station: { name: "Chattogram" } },
      availability: { status: "AVAILABLE", availableSeats: 12 },
    });
    expect(JSON.stringify(body)).not.toMatch(
      /(passengerId|bookingId|paymentId|userId|contactPhone)/i,
    );
  });

  it("filters by station pair through routes that actually contain both", async () => {
    await publicSearchService.listTrainSchedules({
      date: "2030-01-01",
      fromStationId: FROM_ID,
      toStationId: TO_ID,
      page: 1,
      limit: 20,
    });

    expect(routeFindByStationPairMock).toHaveBeenCalledWith(FROM_ID, TO_ID);
    expect(scheduleListPublicBoardMock).toHaveBeenCalledWith(
      expect.objectContaining({ routeIds: [ROUTE_ID], trainIds: [TRAIN_ID] }),
    );
  });

  it("returns nothing when no route serves the station pair", async () => {
    routeFindByStationPairMock.mockResolvedValueOnce([]);

    const result = await publicSearchService.listTrainSchedules({
      date: "2030-01-01",
      fromStationId: FROM_ID,
      toStationId: TO_ID,
      page: 1,
      limit: 20,
    });

    expect(result.items).toEqual([]);
    expect(scheduleListPublicBoardMock).not.toHaveBeenCalled();
  });

  it("extends the board beyond the selected day when upcoming=true", async () => {
    const laterSchedule = {
      ...schedule,
      _id: "64b7f0c2a1b2c3d4e5f60799",
      departureAt: new Date("2030-01-03T04:00:00.000Z"),
      arrivalAt: new Date("2030-01-03T10:00:00.000Z"),
    };
    scheduleListPublicBoardMock.mockResolvedValueOnce({
      items: [laterSchedule],
      meta: { ...meta, total: 1 },
    });

    const result = await publicSearchService.listTrainSchedules({
      date: "2030-01-01",
      upcoming: true,
      page: 1,
      limit: 6,
    });

    expect(scheduleListPublicBoardMock).toHaveBeenCalledWith(
      expect.objectContaining({ dayStart: new Date("2029-12-31T18:00:00.000Z"), dayEnd: null }),
    );
    // The card reports the schedule's real date, not the searched date.
    expect(result.items[0].journeyDate).toBe("2030-01-03");
  });

  it("parses upcoming=true at the public route", async () => {
    const response = await getBoard(
      new NextRequest(
        "http://localhost/api/v1/public/train-schedules?date=2030-01-01&upcoming=true&limit=6",
      ),
    );

    expect(response.status).toBe(200);
    expect(scheduleListPublicBoardMock).toHaveBeenCalledWith(
      expect.objectContaining({ dayEnd: null, limit: 6 }),
    );
  });

  it("applies a train-name search before listing schedules", async () => {
    trainFindIdsBySearchMock.mockResolvedValueOnce([]);

    const result = await publicSearchService.listTrainSchedules({
      date: "2030-01-01",
      search: "No Such Train",
      page: 1,
      limit: 20,
    });

    expect(result.items).toEqual([]);
    expect(scheduleListPublicBoardMock).not.toHaveBeenCalled();
  });
});

describe("public seat map and journey details", () => {
  it("returns coach/seat statuses and per-class fares without personal data", async () => {
    const result = await publicSearchService.getTrainScheduleDetails(SCHEDULE_ID, {});

    expect(result.journeyDate).toBe("2030-01-01");
    expect(result.coaches).toEqual([
      {
        _id: COACH_ID,
        code: "C1",
        coachType: "AC_CHAIR",
        capacity: 2,
        seats: [
          { _id: SEAT_1, seatNumber: "1", seatType: "WINDOW", status: "AVAILABLE" },
          { _id: SEAT_2, seatNumber: "2", seatType: "AISLE", status: "HELD" },
        ],
        farePerSeat: 450,
        fareStatus: "AVAILABLE",
        fareSource: "FARE_RULE",
      },
    ]);
    expect(result.faresByCoachType).toEqual({ AC_CHAIR: 450 });
    expect(JSON.stringify(result)).not.toMatch(
      /(passengerId|passengerName|bookingId|paymentId|userId|contactPhone|contactEmail)/i,
    );
  });

  it("returns independent fares for two coaches of the same class", async () => {
    const COACH_2 = "64b7f0c2a1b2c3d4e5f60730";
    coachListByTrainMock.mockResolvedValueOnce([
      {
        _id: COACH_ID,
        code: "C1",
        coachType: "SLEEPER",
        capacity: 2,
        baseFare: 800,
        isActive: true,
      },
      {
        _id: COACH_2,
        code: "C2",
        coachType: "SLEEPER",
        capacity: 1,
        baseFare: 950,
        isActive: true,
      },
    ]);
    seatListByCoachMock.mockImplementation(async (id: string) =>
      id === COACH_ID
        ? [{ _id: SEAT_1, seatNumber: "1", seatType: "WINDOW", isActive: true }]
        : [{ _id: SEAT_2, seatNumber: "1", seatType: "AISLE", isActive: true }],
    );
    calculateFareMock.mockImplementation(
      async (input: { coachBaseFare?: number | null }) => ({
        perPassenger: input.coachBaseFare ?? 450,
        totalAmount: input.coachBaseFare ?? 450,
        currency: "BDT",
        fareRuleId: null,
        baseAmount: input.coachBaseFare ?? 450,
        reservationCharge: 0,
        vatPercent: 0,
        multiplier: 1,
        fareSource: input.coachBaseFare ? "COACH_BASE_FARE" : "FARE_RULE",
      }),
    );

    const result = await publicSearchService.getTrainScheduleDetails(SCHEDULE_ID, {});

    expect(result.coaches.map((coach) => coach.farePerSeat)).toEqual([800, 950]);
    expect(result.coaches.map((coach) => coach.fareSource)).toEqual([
      "COACH_BASE_FARE",
      "COACH_BASE_FARE",
    ]);
    // Same class, different prices: the compatibility field must not lie.
    expect(result.faresByCoachType).toEqual({ SLEEPER: null });
  });

  it("marks every unreserved seat unavailable when inventory is sold out", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValueOnce({
      ...inventory,
      availableSeats: 0,
      status: "SOLD_OUT",
    });

    const result = await publicSearchService.getTrainScheduleDetails(SCHEDULE_ID, {});

    expect(result.coaches[0].seats.map((seat) => seat.status)).toEqual([
      "UNAVAILABLE",
      "HELD",
    ]);
  });

  it("rejects a journey date that is not the schedule departure date", async () => {
    await expect(
      publicSearchService.getTrainScheduleDetails(SCHEDULE_ID, {
        journeyDate: "2030-01-02",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a destination before the boarding station", async () => {
    await expect(
      publicSearchService.getTrainScheduleDetails(SCHEDULE_ID, {
        fromStationId: TO_ID,
        toStationId: FROM_ID,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a malformed schedule id at the route", async () => {
    const response = await getDetails(
      new NextRequest("http://localhost/api/v1/public/train-schedules/not-an-id"),
      { params: Promise.resolve({ id: "not-an-id" }) },
    );
    expect(response.status).toBe(422);
  });
});
