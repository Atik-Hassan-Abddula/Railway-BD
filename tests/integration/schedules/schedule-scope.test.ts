import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  assertStationScopeMock,
  scheduleFindByIdMock,
  scheduleUpdateMock,
  scheduleDeleteMock,
  routeFindByIdMock,
  trainFindByIdMock,
  bookingCountMock,
  inventoryCountMock,
} = vi.hoisted(() => ({
  assertStationScopeMock: vi.fn(),
  scheduleFindByIdMock: vi.fn(),
  scheduleUpdateMock: vi.fn(),
  scheduleDeleteMock: vi.fn(),
  routeFindByIdMock: vi.fn(),
  trainFindByIdMock: vi.fn(),
  bookingCountMock: vi.fn(),
  inventoryCountMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ assertStationScope: assertStationScopeMock }));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: {
    findById: scheduleFindByIdMock,
    updateById: scheduleUpdateMock,
    deleteById: scheduleDeleteMock,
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
import { ForbiddenError, ValidationError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { scheduleService } from "@/services/schedule.service";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const OLD_ROUTE = "64b7f0c2a1b2c3d4e5f60719";
const NEW_ROUTE = "64b7f0c2a1b2c3d4e5f6071a";
const TRAIN = "64b7f0c2a1b2c3d4e5f6071b";

const stationManager: CurrentUser = {
  id: "manager-1",
  email: "manager@example.com",
  name: "Manager",
  role: ROLES.STATION_MANAGER,
  emailVerified: true,
};

beforeEach(() => {
  assertStationScopeMock.mockResolvedValue(undefined);
  scheduleFindByIdMock.mockResolvedValue({
    _id: ID,
    routeId: OLD_ROUTE,
    trainId: TRAIN,
    departureAt: new Date("2026-12-10T10:00:00Z"),
    arrivalAt: new Date("2026-12-10T12:00:00Z"),
  });
  routeFindByIdMock.mockImplementation(async (id: string) => ({
    _id: id,
    stops: [{ stationId: id === OLD_ROUTE ? "station-old" : "station-new" }],
  }));
  trainFindByIdMock.mockResolvedValue({ _id: TRAIN });
  scheduleUpdateMock.mockResolvedValue({ _id: ID });
  scheduleDeleteMock.mockResolvedValue({ _id: ID });
  bookingCountMock.mockResolvedValue(0);
  inventoryCountMock.mockResolvedValue(0);
});

describe("schedule station scope", () => {
  it("checks the current route's stations before updating", async () => {
    await scheduleService.update(stationManager, ID, { fareMultiplier: 1.5 });

    expect(assertStationScopeMock).toHaveBeenCalledWith(stationManager, ["station-old"]);
    expect(scheduleUpdateMock).toHaveBeenCalled();
  });

  it("checks both routes when moving a schedule", async () => {
    await scheduleService.update(stationManager, ID, { routeId: NEW_ROUTE });

    expect(assertStationScopeMock).toHaveBeenCalledWith(stationManager, ["station-old"]);
    expect(assertStationScopeMock).toHaveBeenCalledWith(stationManager, ["station-new"]);
  });

  it("does not update a schedule outside the caller's scope", async () => {
    assertStationScopeMock.mockRejectedValueOnce(new ForbiddenError());

    await expect(
      scheduleService.update(stationManager, ID, { fareMultiplier: 1.5 }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });

  it("rejects a target route that does not exist", async () => {
    routeFindByIdMock.mockImplementation(async (id: string) =>
      id === NEW_ROUTE ? null : { _id: id, stops: [{ stationId: "station-old" }] },
    );

    await expect(
      scheduleService.update(stationManager, ID, { routeId: NEW_ROUTE }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });

  it("checks scope before deleting", async () => {
    await scheduleService.remove(stationManager, ID);

    expect(assertStationScopeMock).toHaveBeenCalledWith(stationManager, ["station-old"]);
    expect(scheduleDeleteMock).toHaveBeenCalledWith(ID);
  });

  it("does not delete a schedule outside the caller's scope", async () => {
    assertStationScopeMock.mockRejectedValueOnce(new ForbiddenError());

    await expect(scheduleService.remove(stationManager, ID)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    expect(scheduleDeleteMock).not.toHaveBeenCalled();
  });
});
