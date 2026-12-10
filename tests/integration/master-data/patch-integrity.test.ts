import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  assertStationScopeMock,
  getAssignedStationIdsMock,
  scheduleFindByIdMock,
  scheduleUpdateMock,
  scheduleDeleteMock,
  scheduleCountByRouteMock,
  routeFindByIdMock,
  routeUpdateMock,
  coachFindByIdMock,
  coachUpdateMock,
  coachFindByTrainAndCodeMock,
  seatFindByIdMock,
  seatUpdateMock,
  seatFindByCoachAndNumberMock,
  seatCountByCoachMock,
  trainFindByIdMock,
  bookingCountByScheduleMock,
  reservationCountBySeatMock,
  passengerCountBySeatMock,
  inventoryCountByScheduleMock,
} = vi.hoisted(() => ({
  assertStationScopeMock: vi.fn(),
  getAssignedStationIdsMock: vi.fn(async () => []),
  scheduleFindByIdMock: vi.fn(),
  scheduleUpdateMock: vi.fn(),
  scheduleDeleteMock: vi.fn(),
  scheduleCountByRouteMock: vi.fn(),
  routeFindByIdMock: vi.fn(),
  routeUpdateMock: vi.fn(),
  coachFindByIdMock: vi.fn(),
  coachUpdateMock: vi.fn(),
  coachFindByTrainAndCodeMock: vi.fn(),
  seatFindByIdMock: vi.fn(),
  seatUpdateMock: vi.fn(),
  seatFindByCoachAndNumberMock: vi.fn(),
  seatCountByCoachMock: vi.fn(),
  trainFindByIdMock: vi.fn(),
  bookingCountByScheduleMock: vi.fn(),
  reservationCountBySeatMock: vi.fn(),
  passengerCountBySeatMock: vi.fn(),
  inventoryCountByScheduleMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  assertStationScope: assertStationScopeMock,
  getAssignedStationIds: getAssignedStationIdsMock,
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: {
    findById: scheduleFindByIdMock,
    updateById: scheduleUpdateMock,
    deleteById: scheduleDeleteMock,
    countByRouteId: scheduleCountByRouteMock,
    countByTrainId: vi.fn(),
  },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: { findById: routeFindByIdMock, updateById: routeUpdateMock },
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: {
    findById: coachFindByIdMock,
    updateById: coachUpdateMock,
    findByTrainAndCode: coachFindByTrainAndCodeMock,
  },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: {
    findById: seatFindByIdMock,
    updateById: seatUpdateMock,
    findByCoachAndNumber: seatFindByCoachAndNumberMock,
    countByCoachId: seatCountByCoachMock,
  },
}));
vi.mock("@/repositories/train.repository", () => ({
  trainRepository: { findById: trainFindByIdMock },
}));
vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    countByScheduleId: bookingCountByScheduleMock,
    countSeatReservationsBySeatId: reservationCountBySeatMock,
    countPassengersBySeatId: passengerCountBySeatMock,
  },
}));
vi.mock("@/repositories/journey-inventory.repository", () => ({
  journeyInventoryRepository: { countByScheduleId: inventoryCountByScheduleMock },
}));

import { ROLES } from "@/config/roles.config";
import { ConflictError, NotFoundError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { coachService } from "@/services/coach.service";
import { routeService } from "@/services/route.service";
import { scheduleService } from "@/services/schedule.service";
import { seatService } from "@/services/seat.service";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const CURRENT_TRAIN = "64b7f0c2a1b2c3d4e5f60719";
const NEW_TRAIN = "64b7f0c2a1b2c3d4e5f6071a";
const CURRENT_ROUTE = "64b7f0c2a1b2c3d4e5f6071b";
const NEW_ROUTE = "64b7f0c2a1b2c3d4e5f6071c";
const CURRENT_COACH = "64b7f0c2a1b2c3d4e5f6071d";
const NEW_COACH = "64b7f0c2a1b2c3d4e5f6071e";
const STATION_A = "64b7f0c2a1b2c3d4e5f6071f";
const STATION_B = "64b7f0c2a1b2c3d4e5f60720";

const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@example.com",
  name: "Admin",
  role: ROLES.ADMIN,
  emailVerified: true,
};

const schedule = {
  _id: ID,
  trainId: CURRENT_TRAIN,
  routeId: CURRENT_ROUTE,
  departureAt: new Date("2026-12-10T10:00:00Z"),
  arrivalAt: new Date("2026-12-10T12:00:00Z"),
};

beforeEach(() => {
  assertStationScopeMock.mockResolvedValue(undefined);

  scheduleFindByIdMock.mockResolvedValue(schedule);
  scheduleUpdateMock.mockResolvedValue({ _id: ID });
  scheduleDeleteMock.mockResolvedValue({ _id: ID });
  scheduleCountByRouteMock.mockResolvedValue(0);

  routeFindByIdMock.mockImplementation(async (id: string) => ({
    _id: id,
    name: "Route",
    stops: [{ stationId: STATION_A }],
  }));
  routeUpdateMock.mockResolvedValue({ _id: ID });

  coachFindByIdMock.mockResolvedValue({
    _id: ID,
    trainId: CURRENT_TRAIN,
    code: "C1",
    capacity: 40,
  });
  coachUpdateMock.mockResolvedValue({ _id: ID });
  coachFindByTrainAndCodeMock.mockResolvedValue(null);

  seatFindByIdMock.mockResolvedValue({ _id: ID, coachId: CURRENT_COACH, seatNumber: "1" });
  seatUpdateMock.mockResolvedValue({ _id: ID });
  seatFindByCoachAndNumberMock.mockResolvedValue(null);
  seatCountByCoachMock.mockResolvedValue(0);

  trainFindByIdMock.mockResolvedValue({ _id: NEW_TRAIN });
  bookingCountByScheduleMock.mockResolvedValue(0);
  reservationCountBySeatMock.mockResolvedValue(0);
  passengerCountBySeatMock.mockResolvedValue(0);
  inventoryCountByScheduleMock.mockResolvedValue(0);
});

describe("schedule identity changes", () => {
  it("blocks a route change when bookings exist", async () => {
    bookingCountByScheduleMock.mockResolvedValue(1);

    await expect(
      scheduleService.update(admin, ID, { routeId: NEW_ROUTE }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });

  it("blocks a train change when journey inventory exists", async () => {
    inventoryCountByScheduleMock.mockResolvedValue(1);

    await expect(
      scheduleService.update(admin, ID, { trainId: NEW_TRAIN }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });

  it("blocks a departure change when bookings exist", async () => {
    bookingCountByScheduleMock.mockResolvedValue(1);

    await expect(
      scheduleService.update(admin, ID, {
        departureAt: new Date("2026-12-11T10:00:00Z"),
        arrivalAt: new Date("2026-12-11T12:00:00Z"),
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });

  it("allows unrelated safe updates even with bookings", async () => {
    bookingCountByScheduleMock.mockResolvedValue(1);

    await expect(
      scheduleService.update(admin, ID, { fareMultiplier: 1.5 }),
    ).resolves.toBeTruthy();

    expect(bookingCountByScheduleMock).not.toHaveBeenCalled();
    expect(scheduleUpdateMock).toHaveBeenCalled();
  });

  it("does not treat an unchanged identity value as a change", async () => {
    bookingCountByScheduleMock.mockResolvedValue(1);

    await scheduleService.update(admin, ID, { routeId: CURRENT_ROUTE });

    expect(bookingCountByScheduleMock).not.toHaveBeenCalled();
    expect(scheduleUpdateMock).toHaveBeenCalled();
  });
});

describe("missing route fails closed", () => {
  it("never skips station scope during update", async () => {
    routeFindByIdMock.mockResolvedValue(null);

    await expect(
      scheduleService.update(admin, ID, { fareMultiplier: 1.5 }),
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(assertStationScopeMock).not.toHaveBeenCalled();
    expect(scheduleUpdateMock).not.toHaveBeenCalled();
  });

  it("never skips station scope during delete", async () => {
    routeFindByIdMock.mockResolvedValue(null);

    await expect(scheduleService.remove(admin, ID)).rejects.toBeInstanceOf(NotFoundError);

    expect(assertStationScopeMock).not.toHaveBeenCalled();
    expect(scheduleDeleteMock).not.toHaveBeenCalled();
  });
});

describe("route stops changes", () => {
  const stops = [
    { stationId: STATION_A, sequence: 1, distanceKm: 0 },
    { stationId: STATION_B, sequence: 2, distanceKm: 100 },
  ];

  it("blocks stops changes when schedules exist", async () => {
    scheduleCountByRouteMock.mockResolvedValue(1);

    await expect(routeService.update(ID, { stops })).rejects.toBeInstanceOf(ConflictError);

    expect(routeUpdateMock).not.toHaveBeenCalled();
  });

  it("allows unrelated route updates when schedules exist", async () => {
    scheduleCountByRouteMock.mockResolvedValue(1);

    await routeService.update(ID, { name: "Renamed route" });

    expect(routeUpdateMock).toHaveBeenCalled();
  });
});

describe("coach updates", () => {
  it("blocks moving a coach to another train when seats exist", async () => {
    seatCountByCoachMock.mockResolvedValue(3);

    await expect(
      coachService.update(ID, { trainId: NEW_TRAIN }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(coachUpdateMock).not.toHaveBeenCalled();
  });

  it("rejects a capacity below the existing seat count", async () => {
    seatCountByCoachMock.mockResolvedValue(3);

    await expect(
      coachService.update(ID, { capacity: 2 }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(coachUpdateMock).not.toHaveBeenCalled();
  });

  it("allows a capacity reduction that still fits the seats", async () => {
    seatCountByCoachMock.mockResolvedValue(3);

    await expect(coachService.update(ID, { capacity: 10 })).resolves.toBeTruthy();

    expect(coachUpdateMock).toHaveBeenCalled();
  });
});

describe("seat updates", () => {
  it("blocks moving a seat to another coach when reservations exist", async () => {
    reservationCountBySeatMock.mockResolvedValue(1);

    await expect(
      seatService.update(ID, { coachId: NEW_COACH }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(seatUpdateMock).not.toHaveBeenCalled();
  });

  it("blocks moving a seat to another coach when passengers exist", async () => {
    passengerCountBySeatMock.mockResolvedValue(1);

    await expect(
      seatService.update(ID, { coachId: NEW_COACH }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(seatUpdateMock).not.toHaveBeenCalled();
  });
});
