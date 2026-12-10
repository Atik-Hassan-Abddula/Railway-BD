import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  trainFindByIdMock,
  trainDeleteMock,
  coachCountByTrainMock,
  coachFindByIdMock,
  coachDeleteMock,
  scheduleCountByTrainMock,
  scheduleCountByRouteMock,
  scheduleFindByIdMock,
  scheduleUpdateMock,
  scheduleDeleteMock,
  stationFindByIdMock,
  stationDeleteMock,
  routeCountByStationMock,
  routeFindByIdMock,
  routeDeleteMock,
  bookingCountByStationMock,
  bookingCountByScheduleMock,
  reservationCountBySeatMock,
  passengerCountBySeatMock,
  userCountByStationMock,
  inventoryCountByScheduleMock,
  seatFindByIdMock,
  seatDeleteMock,
  seatCountByCoachMock,
} = vi.hoisted(() => ({
  trainFindByIdMock: vi.fn(),
  trainDeleteMock: vi.fn(),
  coachCountByTrainMock: vi.fn(),
  coachFindByIdMock: vi.fn(),
  coachDeleteMock: vi.fn(),
  scheduleCountByTrainMock: vi.fn(),
  scheduleCountByRouteMock: vi.fn(),
  scheduleFindByIdMock: vi.fn(),
  scheduleUpdateMock: vi.fn(),
  scheduleDeleteMock: vi.fn(),
  stationFindByIdMock: vi.fn(),
  stationDeleteMock: vi.fn(),
  routeCountByStationMock: vi.fn(),
  routeFindByIdMock: vi.fn(),
  routeDeleteMock: vi.fn(),
  bookingCountByStationMock: vi.fn(),
  bookingCountByScheduleMock: vi.fn(),
  reservationCountBySeatMock: vi.fn(),
  passengerCountBySeatMock: vi.fn(),
  userCountByStationMock: vi.fn(),
  inventoryCountByScheduleMock: vi.fn(),
  seatFindByIdMock: vi.fn(),
  seatDeleteMock: vi.fn(),
  seatCountByCoachMock: vi.fn(),
}));

vi.mock("@/repositories/train.repository", () => ({
  trainRepository: { findById: trainFindByIdMock, deleteById: trainDeleteMock },
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: {
    countByTrainId: coachCountByTrainMock,
    findById: coachFindByIdMock,
    deleteById: coachDeleteMock,
  },
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: {
    countByTrainId: scheduleCountByTrainMock,
    countByRouteId: scheduleCountByRouteMock,
    findById: scheduleFindByIdMock,
    updateById: scheduleUpdateMock,
    deleteById: scheduleDeleteMock,
  },
}));
vi.mock("@/repositories/station.repository", () => ({
  stationRepository: { findById: stationFindByIdMock, deleteById: stationDeleteMock },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: {
    countByStationId: routeCountByStationMock,
    findById: routeFindByIdMock,
    deleteById: routeDeleteMock,
  },
}));
vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    countByStationId: bookingCountByStationMock,
    countByScheduleId: bookingCountByScheduleMock,
    countSeatReservationsBySeatId: reservationCountBySeatMock,
    countPassengersBySeatId: passengerCountBySeatMock,
  },
}));
vi.mock("@/repositories/user.repository", () => ({
  userRepository: { countByStationId: userCountByStationMock },
}));
vi.mock("@/repositories/journey-inventory.repository", () => ({
  journeyInventoryRepository: { countByScheduleId: inventoryCountByScheduleMock },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: {
    findById: seatFindByIdMock,
    deleteById: seatDeleteMock,
    countByCoachId: seatCountByCoachMock,
  },
}));

import { ROLES } from "@/config/roles.config";
import { ConflictError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { coachService } from "@/services/coach.service";
import { routeService } from "@/services/route.service";
import { scheduleService } from "@/services/schedule.service";
import { seatService } from "@/services/seat.service";
import { stationService } from "@/services/station.service";
import { trainService } from "@/services/train.service";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@example.com",
  name: "Admin",
  role: ROLES.ADMIN,
  emailVerified: true,
};

beforeEach(() => {
  trainFindByIdMock.mockResolvedValue({ _id: ID });
  trainDeleteMock.mockResolvedValue({ _id: ID });
  coachCountByTrainMock.mockResolvedValue(0);
  coachFindByIdMock.mockResolvedValue({ _id: ID });
  coachDeleteMock.mockResolvedValue({ _id: ID });
  scheduleCountByTrainMock.mockResolvedValue(0);

  stationFindByIdMock.mockResolvedValue({ _id: ID });
  stationDeleteMock.mockResolvedValue({ _id: ID });
  routeCountByStationMock.mockResolvedValue(0);
  bookingCountByStationMock.mockResolvedValue(0);
  userCountByStationMock.mockResolvedValue(0);

  routeFindByIdMock.mockResolvedValue({
    _id: ID,
    stops: [{ stationId: "64b7f0c2a1b2c3d4e5f6071c" }],
  });
  routeDeleteMock.mockResolvedValue({ _id: ID });
  scheduleCountByRouteMock.mockResolvedValue(0);

  scheduleFindByIdMock.mockResolvedValue({
    _id: ID,
    routeId: "64b7f0c2a1b2c3d4e5f60719",
    trainId: "64b7f0c2a1b2c3d4e5f6071a",
    departureAt: new Date("2026-12-10T10:00:00Z"),
    arrivalAt: new Date("2026-12-10T12:00:00Z"),
  });
  scheduleDeleteMock.mockResolvedValue({ _id: ID });
  scheduleUpdateMock.mockResolvedValue({ _id: ID });
  bookingCountByScheduleMock.mockResolvedValue(0);
  inventoryCountByScheduleMock.mockResolvedValue(0);

  seatFindByIdMock.mockResolvedValue({ _id: ID });
  seatDeleteMock.mockResolvedValue({ _id: ID });
  seatCountByCoachMock.mockResolvedValue(0);
  reservationCountBySeatMock.mockResolvedValue(0);
  passengerCountBySeatMock.mockResolvedValue(0);
});

describe("train deletion", () => {
  it("refuses to delete a train referenced by coaches", async () => {
    coachCountByTrainMock.mockResolvedValue(1);
    await expect(trainService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(trainDeleteMock).not.toHaveBeenCalled();
  });

  it("refuses to delete a train referenced by schedules (and therefore bookings)", async () => {
    scheduleCountByTrainMock.mockResolvedValue(2);
    await expect(trainService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(trainDeleteMock).not.toHaveBeenCalled();
  });

  it("deletes an unreferenced train", async () => {
    await trainService.remove(ID);
    expect(trainDeleteMock).toHaveBeenCalledWith(ID);
  });
});

describe("station deletion", () => {
  it("refuses to delete a station referenced by routes", async () => {
    routeCountByStationMock.mockResolvedValue(1);
    await expect(stationService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(stationDeleteMock).not.toHaveBeenCalled();
  });

  it("refuses to delete a station referenced by bookings", async () => {
    bookingCountByStationMock.mockResolvedValue(1);
    await expect(stationService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(stationDeleteMock).not.toHaveBeenCalled();
  });

  it("refuses to delete a station assigned to staff", async () => {
    userCountByStationMock.mockResolvedValue(1);
    await expect(stationService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(stationDeleteMock).not.toHaveBeenCalled();
  });

  it("deletes an unreferenced station", async () => {
    await stationService.remove(ID);
    expect(stationDeleteMock).toHaveBeenCalledWith(ID);
  });
});

describe("route deletion", () => {
  it("refuses to delete a route referenced by schedules", async () => {
    scheduleCountByRouteMock.mockResolvedValue(1);
    await expect(routeService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(routeDeleteMock).not.toHaveBeenCalled();
  });

  it("deletes an unreferenced route", async () => {
    await routeService.remove(ID);
    expect(routeDeleteMock).toHaveBeenCalledWith(ID);
  });
});

describe("schedule deletion", () => {
  it("refuses to delete a schedule referenced by bookings", async () => {
    bookingCountByScheduleMock.mockResolvedValue(1);
    await expect(scheduleService.remove(admin, ID)).rejects.toBeInstanceOf(ConflictError);
    expect(scheduleDeleteMock).not.toHaveBeenCalled();
  });

  it("refuses to delete a schedule referenced by journey inventory", async () => {
    inventoryCountByScheduleMock.mockResolvedValue(1);
    await expect(scheduleService.remove(admin, ID)).rejects.toBeInstanceOf(ConflictError);
    expect(scheduleDeleteMock).not.toHaveBeenCalled();
  });

  it("deletes an unreferenced schedule", async () => {
    await scheduleService.remove(admin, ID);
    expect(scheduleDeleteMock).toHaveBeenCalledWith(ID);
  });
});

describe("coach deletion", () => {
  it("refuses to delete a coach referenced by seats", async () => {
    seatCountByCoachMock.mockResolvedValue(1);
    await expect(coachService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(coachDeleteMock).not.toHaveBeenCalled();
  });

  it("deletes an unreferenced coach", async () => {
    await coachService.remove(ID);
    expect(seatCountByCoachMock).toHaveBeenCalledWith(ID);
    expect(coachDeleteMock).toHaveBeenCalledWith(ID);
  });
});

describe("seat deletion", () => {
  it("refuses to delete a seat referenced by seat reservations", async () => {
    reservationCountBySeatMock.mockResolvedValue(1);
    await expect(seatService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(seatDeleteMock).not.toHaveBeenCalled();
  });

  it("refuses to delete a seat referenced by passengers", async () => {
    passengerCountBySeatMock.mockResolvedValue(1);
    await expect(seatService.remove(ID)).rejects.toBeInstanceOf(ConflictError);
    expect(seatDeleteMock).not.toHaveBeenCalled();
  });

  it("deletes an unreferenced seat", async () => {
    await seatService.remove(ID);
    expect(seatDeleteMock).toHaveBeenCalledWith(ID);
  });
});
