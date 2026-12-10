import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  assertStationScopeMock,
  scheduleFindByIdMock,
  scheduleCreateMock,
  scheduleUpdateMock,
  scheduleFindOverlappingMock,
  routeFindByIdMock,
  trainFindByIdMock,
  bookingCountMock,
  inventoryCountMock,
} = vi.hoisted(() => ({
  assertStationScopeMock: vi.fn(),
  scheduleFindByIdMock: vi.fn(),
  scheduleCreateMock: vi.fn(),
  scheduleUpdateMock: vi.fn(),
  scheduleFindOverlappingMock: vi.fn(),
  routeFindByIdMock: vi.fn(),
  trainFindByIdMock: vi.fn(),
  bookingCountMock: vi.fn(),
  inventoryCountMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ assertStationScope: assertStationScopeMock }));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: {
    findById: scheduleFindByIdMock,
    create: scheduleCreateMock,
    updateById: scheduleUpdateMock,
    findOverlapping: scheduleFindOverlappingMock,
  },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: { findById: routeFindByIdMock },
}));
vi.mock("@/repositories/train.repository", () => ({
  trainRepository: { findById: trainFindByIdMock },
}));
vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: { countByScheduleId: bookingCountMock },
}));
vi.mock("@/repositories/journey-inventory.repository", () => ({
  journeyInventoryRepository: { countByScheduleId: inventoryCountMock },
}));

import { ROLES } from "@/config/roles.config";
import { ConflictError, ValidationError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { scheduleService } from "@/services/schedule.service";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const TRAIN = "64b7f0c2a1b2c3d4e5f60719";
const TRAIN_2 = "64b7f0c2a1b2c3d4e5f6071a";
const ROUTE = "64b7f0c2a1b2c3d4e5f6071b";
const ROUTE_2 = "64b7f0c2a1b2c3d4e5f6071c";
const STATION_1 = "64b7f0c2a1b2c3d4e5f6071d";
const STATION_2 = "64b7f0c2a1b2c3d4e5f6071e";

const DEPARTURE = new Date("2030-01-01T10:00:00Z");
const ARRIVAL = new Date("2030-01-01T16:00:00Z");
const NEXT_DEPARTURE = new Date("2030-01-02T10:00:00Z");
const NEXT_ARRIVAL = new Date("2030-01-02T16:00:00Z");

const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@example.com",
  name: "Admin",
  role: ROLES.ADMIN,
  emailVerified: true,
};

function makeRoute(overrides: Record<string, unknown> = {}) {
  return {
    _id: ROUTE,
    isActive: true,
    stops: [
      {
        stationId: STATION_1,
        sequence: 1,
        distanceKm: 0,
        arrivalOffsetMinutes: 0,
        departureOffsetMinutes: 0,
      },
      {
        stationId: STATION_2,
        sequence: 2,
        distanceKm: 100,
        arrivalOffsetMinutes: 120,
        departureOffsetMinutes: 125,
      },
    ],
    ...overrides,
  };
}

const existingSchedule = {
  _id: ID,
  trainId: TRAIN,
  routeId: ROUTE,
  departureAt: DEPARTURE,
  arrivalAt: ARRIVAL,
  status: "SCHEDULED",
  isActive: true,
};

const createInput = {
  trainId: TRAIN,
  routeId: ROUTE,
  departureAt: DEPARTURE,
  arrivalAt: ARRIVAL,
};

beforeEach(() => {
  assertStationScopeMock.mockReset().mockResolvedValue(undefined);
  scheduleFindByIdMock.mockReset().mockResolvedValue(existingSchedule);
  scheduleCreateMock.mockReset().mockImplementation(async (data: unknown) => ({ _id: ID, ...(data as object) }));
  scheduleUpdateMock.mockReset().mockResolvedValue({ _id: ID });
  scheduleFindOverlappingMock.mockReset().mockResolvedValue(null);
  routeFindByIdMock.mockReset().mockImplementation(async (id: string) => makeRoute({ _id: id }));
  trainFindByIdMock
    .mockReset()
    .mockResolvedValue({ _id: TRAIN, isActive: true, status: "ACTIVE" });
  bookingCountMock.mockReset().mockResolvedValue(0);
  inventoryCountMock.mockReset().mockResolvedValue(0);
});

describe("schedule creation validation", () => {
  it("creates a future schedule and keeps station scope", async () => {
    await scheduleService.create(admin, createInput);

    expect(assertStationScopeMock).toHaveBeenCalledWith(admin, [STATION_1, STATION_2]);
    expect(scheduleCreateMock).toHaveBeenCalledTimes(1);
  });

  it("rejects missing train or route references", async () => {
    trainFindByIdMock.mockResolvedValueOnce(null);
    await expect(scheduleService.create(admin, createInput)).rejects.toBeInstanceOf(
      ValidationError,
    );

    routeFindByIdMock.mockResolvedValueOnce(null);
    await expect(scheduleService.create(admin, createInput)).rejects.toBeInstanceOf(
      ValidationError,
    );

    expect(scheduleCreateMock).not.toHaveBeenCalled();
  });

  it("rejects an inactive train (boolean or status)", async () => {
    trainFindByIdMock.mockResolvedValueOnce({ _id: TRAIN, isActive: false, status: "ACTIVE" });
    await expect(scheduleService.create(admin, createInput)).rejects.toThrow("Train is inactive");

    trainFindByIdMock.mockResolvedValueOnce({ _id: TRAIN, isActive: true, status: "INACTIVE" });
    await expect(scheduleService.create(admin, createInput)).rejects.toThrow("Train is inactive");
  });

  it("rejects an inactive route", async () => {
    routeFindByIdMock.mockResolvedValueOnce(makeRoute({ isActive: false }));

    await expect(scheduleService.create(admin, createInput)).rejects.toThrow("Route is inactive");
  });

  it("rejects a departure in the past", async () => {
    await expect(
      scheduleService.create(admin, {
        ...createInput,
        departureAt: new Date(Date.now() - 60_000),
        arrivalAt: new Date(Date.now() + 3_600_000),
      }),
    ).rejects.toThrow("Departure must be in the future");

    expect(scheduleCreateMock).not.toHaveBeenCalled();
  });

  it("rejects a schedule shorter than the route duration", async () => {
    await expect(
      scheduleService.create(admin, {
        ...createInput,
        arrivalAt: new Date("2030-01-01T11:00:00Z"),
      }),
    ).rejects.toThrow(/shorter than the route duration/);
  });

  it("accepts a schedule matching the route duration", async () => {
    await scheduleService.create(admin, {
      ...createInput,
      arrivalAt: new Date("2030-01-01T12:05:00Z"),
    });

    expect(scheduleCreateMock).toHaveBeenCalled();
  });

  it("skips the duration check when the route has no offsets", async () => {
    routeFindByIdMock.mockResolvedValueOnce(
      makeRoute({ stops: [{ stationId: STATION_1, sequence: 1, distanceKm: 0 }] }),
    );

    await scheduleService.create(admin, {
      ...createInput,
      arrivalAt: new Date("2030-01-01T10:30:00Z"),
    });

    expect(scheduleCreateMock).toHaveBeenCalled();
  });

  it("returns a conflict when the train already has an overlapping schedule", async () => {
    scheduleFindOverlappingMock.mockResolvedValueOnce({ _id: "other-schedule" });

    await expect(scheduleService.create(admin, createInput)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(scheduleCreateMock).not.toHaveBeenCalled();
  });
});

describe("schedule update validation", () => {
  it("excludes the edited schedule when checking overlap", async () => {
    await scheduleService.update(admin, ID, {
      departureAt: NEXT_DEPARTURE,
      arrivalAt: NEXT_ARRIVAL,
    });

    expect(scheduleFindOverlappingMock).toHaveBeenCalledWith(
      TRAIN,
      NEXT_DEPARTURE,
      NEXT_ARRIVAL,
      ID,
    );
  });

  it("skips overlap checks for unrelated edits", async () => {
    await scheduleService.update(admin, ID, { fareMultiplier: 1.5 });

    expect(scheduleFindOverlappingMock).not.toHaveBeenCalled();
    expect(scheduleUpdateMock).toHaveBeenCalled();
  });

  it("rejects an overlapping update", async () => {
    scheduleFindOverlappingMock.mockResolvedValueOnce({ _id: "other-schedule" });

    await expect(
      scheduleService.update(admin, ID, {
        departureAt: NEXT_DEPARTURE,
        arrivalAt: NEXT_ARRIVAL,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });

  it("allows a non-overlapping update", async () => {
    await scheduleService.update(admin, ID, {
      departureAt: NEXT_DEPARTURE,
      arrivalAt: NEXT_ARRIVAL,
    });

    expect(scheduleUpdateMock).toHaveBeenCalled();
  });

  it("rejects moving a departure into the past", async () => {
    await expect(
      scheduleService.update(admin, ID, {
        departureAt: new Date(Date.now() - 60_000),
        arrivalAt: new Date(Date.now() + 3_600_000),
      }),
    ).rejects.toThrow("Departure must be in the future");
  });

  it("still allows unrelated edits on a historical schedule", async () => {
    scheduleFindByIdMock.mockResolvedValueOnce({
      ...existingSchedule,
      departureAt: new Date("2020-01-01T10:00:00Z"),
      arrivalAt: new Date("2020-01-01T12:00:00Z"),
    });

    await scheduleService.update(admin, ID, { fareMultiplier: 2 });

    expect(scheduleUpdateMock).toHaveBeenCalled();
  });

  it("rejects moving to an inactive route or train", async () => {
    routeFindByIdMock.mockImplementation(async (id: string) =>
      id === ROUTE_2 ? makeRoute({ _id: ROUTE_2, isActive: false }) : makeRoute({ _id: id }),
    );

    await expect(
      scheduleService.update(admin, ID, { routeId: ROUTE_2 }),
    ).rejects.toThrow("Route is inactive");

    trainFindByIdMock.mockResolvedValueOnce({
      _id: TRAIN_2,
      isActive: false,
      status: "ACTIVE",
    });
    await expect(
      scheduleService.update(admin, ID, { trainId: TRAIN_2 }),
    ).rejects.toThrow("Train is inactive");
  });

  it("validates the route duration when moving to a longer route", async () => {
    routeFindByIdMock.mockImplementation(async (id: string) =>
      id === ROUTE_2
        ? makeRoute({
            _id: ROUTE_2,
            stops: [
              { stationId: STATION_1, sequence: 1, arrivalOffsetMinutes: 0, departureOffsetMinutes: 0 },
              { stationId: STATION_2, sequence: 2, arrivalOffsetMinutes: 500, departureOffsetMinutes: 500 },
            ],
          })
        : makeRoute({ _id: id }),
    );

    await expect(
      scheduleService.update(admin, ID, { routeId: ROUTE_2 }),
    ).rejects.toThrow(/shorter than the route duration/);
  });

  it("re-checks overlap when a cancelled schedule is reactivated", async () => {
    scheduleFindByIdMock.mockResolvedValueOnce({ ...existingSchedule, status: "CANCELLED" });

    await scheduleService.update(admin, ID, { status: "SCHEDULED" });

    expect(scheduleFindOverlappingMock).toHaveBeenCalledWith(
      TRAIN,
      DEPARTURE,
      ARRIVAL,
      ID,
    );
  });

  it("keeps booking/inventory identity protection ahead of overlap checks", async () => {
    bookingCountMock.mockResolvedValueOnce(1);

    await expect(
      scheduleService.update(admin, ID, {
        departureAt: NEXT_DEPARTURE,
        arrivalAt: NEXT_ARRIVAL,
      }),
    ).rejects.toThrow(/cannot change while bookings or journey inventory reference it/);

    expect(scheduleFindOverlappingMock).not.toHaveBeenCalled();
    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });
});
