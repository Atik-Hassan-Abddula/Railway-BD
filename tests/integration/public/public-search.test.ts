import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  stationFindByIdsMock,
  stationListPublicMock,
  routeFindByStationPairMock,
  scheduleListPublicMock,
  trainFindActiveIdsMock,
  trainFindByIdsMock,
  inventoryFindByScheduleIdsAndDateMock,
  calculateFareMock,
} = vi.hoisted(() => ({
  stationFindByIdsMock: vi.fn(),
  stationListPublicMock: vi.fn(),
  routeFindByStationPairMock: vi.fn(),
  scheduleListPublicMock: vi.fn(),
  trainFindActiveIdsMock: vi.fn(),
  trainFindByIdsMock: vi.fn(),
  inventoryFindByScheduleIdsAndDateMock: vi.fn(),
  calculateFareMock: vi.fn(),
}));

vi.mock("@/repositories/station.repository", () => ({
  stationRepository: {
    findByIds: stationFindByIdsMock,
    listPublic: stationListPublicMock,
  },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: { findByStationPair: routeFindByStationPairMock },
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: { listPublic: scheduleListPublicMock },
}));
vi.mock("@/repositories/train.repository", () => ({
  trainRepository: {
    findActiveIds: trainFindActiveIdsMock,
    findByIds: trainFindByIdsMock,
  },
}));
vi.mock("@/repositories/journey-inventory.repository", () => ({
  journeyInventoryRepository: {
    findByScheduleIdsAndDate: inventoryFindByScheduleIdsAndDateMock,
  },
}));
vi.mock("@/services/fare-rule.service", () => ({
  fareRuleService: { calculateFare: calculateFareMock },
}));

import { NextRequest } from "next/server";
import { ServiceUnavailableError, ValidationError } from "@/lib/api-error";
import { publicSearchService } from "@/services/public-search.service";
import { GET as getPublicStations } from "@/app/api/v1/public/stations/route";
import { GET as getPublicSchedules } from "@/app/api/v1/public/schedules/route";

const FROM_ID = "64b7f0c2a1b2c3d4e5f60718";
const TO_ID = "64b7f0c2a1b2c3d4e5f60719";
const ROUTE_ID = "64b7f0c2a1b2c3d4e5f6071a";
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f6071b";
const SCHEDULE_ID = "64b7f0c2a1b2c3d4e5f6071c";
const INVENTORY_ID = "64b7f0c2a1b2c3d4e5f6071d";

const fromStation = {
  _id: FROM_ID,
  code: "DAC",
  name: "Dhaka",
  district: "Dhaka",
  division: "Dhaka",
  isActive: true,
};
const toStation = {
  _id: TO_ID,
  code: "CTG",
  name: "Chattogram",
  district: "Chattogram",
  division: "Chattogram",
  isActive: true,
};

const route = {
  _id: ROUTE_ID,
  name: "Dhaka - Chattogram",
  code: "DAC-CTG",
  isActive: true,
  stops: [
    {
      stationId: FROM_ID,
      sequence: 1,
      distanceKm: 0,
      arrivalOffsetMinutes: 0,
      departureOffsetMinutes: 0,
    },
    {
      stationId: TO_ID,
      sequence: 2,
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
const baseQuery = {
  fromStationId: FROM_ID,
  toStationId: TO_ID,
  date: "2030-01-01",
  page: 1,
  limit: 20,
};

beforeEach(() => {
  stationFindByIdsMock.mockReset().mockResolvedValue([fromStation, toStation]);
  stationListPublicMock
    .mockReset()
    .mockResolvedValue({ items: [fromStation, toStation], meta: { ...meta, total: 2 } });
  routeFindByStationPairMock.mockReset().mockResolvedValue([route]);
  scheduleListPublicMock.mockReset().mockResolvedValue({ items: [schedule], meta });
  trainFindActiveIdsMock.mockReset().mockResolvedValue([TRAIN_ID]);
  trainFindByIdsMock.mockReset().mockResolvedValue([train]);
  inventoryFindByScheduleIdsAndDateMock.mockReset().mockResolvedValue([inventory]);
  calculateFareMock.mockReset().mockResolvedValue({
    perPassenger: 450,
    totalAmount: 450,
    currency: "BDT",
    fareRuleId: "rule-1",
  });
});

describe("anonymous public routes", () => {
  it("serves the station catalogue without a session", async () => {
    // No session module is mocked: the route must not import an auth guard.
    const response = await getPublicStations(
      new NextRequest("http://localhost/api/v1/public/stations?page=1&limit=20"),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toEqual([
      {
        _id: FROM_ID,
        code: "DAC",
        name: "Dhaka",
        district: "Dhaka",
        division: "Dhaka",
      },
      {
        _id: TO_ID,
        code: "CTG",
        name: "Chattogram",
        district: "Chattogram",
        division: "Chattogram",
      },
    ]);
    expect(stationListPublicMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 20 }),
    );
  });

  it("serves schedule search without a session", async () => {
    const params = new URLSearchParams({
      fromStationId: FROM_ID,
      toStationId: TO_ID,
      date: "2030-01-01",
    });
    const response = await getPublicSchedules(
      new NextRequest(`http://localhost/api/v1/public/schedules?${params.toString()}`),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data[0].scheduleId).toBe(SCHEDULE_ID);
  });

  it("rejects malformed ids and dates at the route", async () => {
    const badId = await getPublicSchedules(
      new NextRequest(
        `http://localhost/api/v1/public/schedules?fromStationId=bad&toStationId=${TO_ID}&date=2030-01-01`,
      ),
    );
    expect(badId.status).toBe(422);

    const badDate = await getPublicSchedules(
      new NextRequest(
        `http://localhost/api/v1/public/schedules?fromStationId=${FROM_ID}&toStationId=${TO_ID}&date=2030-02-30`,
      ),
    );
    expect(badDate.status).toBe(422);
  });
});

describe("public schedule search validation", () => {
  it("rejects the same From and To station", async () => {
    await expect(
      publicSearchService.searchSchedules({ ...baseQuery, toStationId: FROM_ID }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(routeFindByStationPairMock).not.toHaveBeenCalled();
  });

  it("rejects unknown stations", async () => {
    stationFindByIdsMock.mockResolvedValueOnce([fromStation]);

    await expect(publicSearchService.searchSchedules(baseQuery)).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it("rejects inactive stations", async () => {
    stationFindByIdsMock.mockResolvedValueOnce([
      { ...fromStation, isActive: false },
      toStation,
    ]);

    await expect(publicSearchService.searchSchedules(baseQuery)).rejects.toThrow(
      /not available/,
    );
  });

  it("skips routes where From comes after To", async () => {
    const [fromStop, toStop] = route.stops;
    routeFindByStationPairMock.mockResolvedValueOnce([
      { ...route, stops: [{ ...fromStop, sequence: 2 }, { ...toStop, sequence: 1 }] },
    ]);

    const result = await publicSearchService.searchSchedules(baseQuery);

    expect(result.items).toEqual([]);
    expect(result.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
    expect(scheduleListPublicMock).not.toHaveBeenCalled();
  });

  it("returns nothing when no active trains exist", async () => {
    trainFindActiveIdsMock.mockResolvedValueOnce([]);

    const result = await publicSearchService.searchSchedules(baseQuery);

    expect(result.items).toEqual([]);
    expect(scheduleListPublicMock).not.toHaveBeenCalled();
  });
});

describe("public schedule search projection", () => {
  it("returns the safe public fields for a valid station pair", async () => {
    const result = await publicSearchService.searchSchedules(baseQuery);

    expect(result.items).toEqual([
      {
        scheduleId: SCHEDULE_ID,
        train: {
          _id: TRAIN_ID,
          name: "Suborno Express",
          code: "SUBORNO",
          trainType: "INTERCITY",
        },
        route: { _id: ROUTE_ID, name: "Dhaka - Chattogram", code: "DAC-CTG" },
        journeyDate: "2030-01-01",
        from: {
          station: { _id: FROM_ID, name: "Dhaka", code: "DAC" },
          sequence: 1,
          departureAt: "2030-01-01T04:00:00.000Z",
        },
        to: {
          station: { _id: TO_ID, name: "Chattogram", code: "CTG" },
          sequence: 2,
          arrivalAt: "2030-01-01T06:00:00.000Z",
        },
        durationMinutes: 120,
        fare: { perPassenger: 450, currency: "BDT" },
        availability: {
          scope: "WHOLE_JOURNEY",
          status: "AVAILABLE",
          totalSeats: 80,
          availableSeats: 12,
        },
        scheduleStatus: "SCHEDULED",
      },
    ]);

    expect(calculateFareMock).toHaveBeenCalledWith({
      distanceKm: 120,
      passengerCount: 1,
      trainType: "INTERCITY",
      fareMultiplier: 1,
    });
  });

  it("uses Asia/Dhaka day boundaries for the journey date", async () => {
    await publicSearchService.searchSchedules(baseQuery);

    expect(scheduleListPublicMock).toHaveBeenCalledWith(
      expect.objectContaining({
        dayStart: new Date("2029-12-31T18:00:00.000Z"),
        dayEnd: new Date("2030-01-01T18:00:00.000Z"),
      }),
    );
  });

  it("reports NOT_AVAILABLE when no inventory exists", async () => {
    inventoryFindByScheduleIdsAndDateMock.mockResolvedValueOnce([]);

    const [item] = (await publicSearchService.searchSchedules(baseQuery)).items;

    expect(item.availability).toEqual({
      scope: "WHOLE_JOURNEY",
      status: "NOT_AVAILABLE",
      totalSeats: null,
      availableSeats: null,
    });
  });

  it("marks sold-out inventory", async () => {
    inventoryFindByScheduleIdsAndDateMock.mockResolvedValueOnce([
      { ...inventory, availableSeats: 0 },
    ]);

    const [item] = (await publicSearchService.searchSchedules(baseQuery)).items;

    expect(item.availability.status).toBe("SOLD_OUT");
    expect(item.availability.availableSeats).toBe(0);
  });

  it("returns a null fare when no fare rule matches", async () => {
    calculateFareMock.mockRejectedValueOnce(new ServiceUnavailableError());

    const [item] = (await publicSearchService.searchSchedules(baseQuery)).items;

    expect(item.fare).toBeNull();
  });

  it("propagates unexpected fare errors", async () => {
    calculateFareMock.mockRejectedValueOnce(new Error("database down"));

    await expect(publicSearchService.searchSchedules(baseQuery)).rejects.toThrow(
      "database down",
    );
  });

  it("passes pagination through and returns its meta", async () => {
    scheduleListPublicMock.mockResolvedValueOnce({
      items: [schedule],
      meta: { page: 2, limit: 5, total: 6, totalPages: 2 },
    });

    const result = await publicSearchService.searchSchedules({
      ...baseQuery,
      page: 2,
      limit: 5,
    });

    expect(scheduleListPublicMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 5 }),
    );
    expect(result.meta).toEqual({ page: 2, limit: 5, total: 6, totalPages: 2 });
  });

  it("does not expose internal or sensitive fields", async () => {
    const [item] = (await publicSearchService.searchSchedules(baseQuery)).items;

    expect(Object.keys(item).sort()).toEqual(
      [
        "availability",
        "durationMinutes",
        "fare",
        "from",
        "journeyDate",
        "route",
        "scheduleId",
        "scheduleStatus",
        "to",
        "train",
      ].sort(),
    );
    expect(Object.keys(item.availability).sort()).toEqual(
      ["availableSeats", "scope", "status", "totalSeats"].sort(),
    );
    expect(JSON.stringify(item)).not.toMatch(
      /(passengerId|passengerIds|paymentId|reservationId|seatId|bookingId|userId|contactPhone|contactEmail)/i,
    );
  });
});
