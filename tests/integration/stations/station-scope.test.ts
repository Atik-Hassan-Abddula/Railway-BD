import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  stationListMock,
  routeIdsMock,
  scheduleListMock,
  trainIdsMock,
  coachListMock,
  coachIdsMock,
  seatListMock,
} = vi.hoisted(() => ({
  stationListMock: vi.fn(),
  routeIdsMock: vi.fn(),
  scheduleListMock: vi.fn(),
  trainIdsMock: vi.fn(),
  coachListMock: vi.fn(),
  coachIdsMock: vi.fn(),
  seatListMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ assertStationScope: vi.fn() }));

vi.mock("@/repositories/station.repository", () => ({
  stationRepository: { list: stationListMock },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: { findIdsByStationIds: routeIdsMock },
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: { list: scheduleListMock, findTrainIdsByRouteIds: trainIdsMock },
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: { list: coachListMock, findIdsByTrainIds: coachIdsMock },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: { list: seatListMock },
}));

import { coachService } from "@/services/coach.service";
import { scheduleService } from "@/services/schedule.service";
import { seatService } from "@/services/seat.service";
import { stationService } from "@/services/station.service";

const page = { page: 1, limit: 20 };
const result = { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } };

beforeEach(() => {
  stationListMock.mockResolvedValue(result);
  scheduleListMock.mockResolvedValue(result);
  coachListMock.mockResolvedValue(result);
  seatListMock.mockResolvedValue(result);
});

describe("station-scoped reads", () => {
  it("filters station lists by assigned stations", async () => {
    await stationService.list(
      { ...page },
      ["station-1", "station-2"],
    );
    expect(stationListMock).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ["station-1", "station-2"] }),
    );
  });

  it("does not filter station lists without a scope", async () => {
    await stationService.list({ ...page });
    expect(stationListMock.mock.calls[0][0].ids).toBeUndefined();
  });

  it("filters schedules by routes that serve assigned stations", async () => {
    routeIdsMock.mockResolvedValue(["route-1"]);
    await scheduleService.list({ ...page }, ["station-1"]);
    expect(scheduleListMock).toHaveBeenCalledWith(
      expect.objectContaining({ routeIds: ["route-1"] }),
    );
  });

  it("returns nothing when a requested route is outside the station scope", async () => {
    routeIdsMock.mockResolvedValue(["route-1"]);
    const scoped = await scheduleService.list({ ...page, routeId: "route-2" }, ["station-1"]);
    expect(scoped).toEqual(result);
    expect(scheduleListMock).not.toHaveBeenCalled();
  });

  it("returns nothing when the station has no routes", async () => {
    routeIdsMock.mockResolvedValue([]);
    await scheduleService.list({ ...page }, ["station-1"]);
    expect(scheduleListMock).not.toHaveBeenCalled();
  });

  it("rejects a coach filter for a train outside the station scope", async () => {
    routeIdsMock.mockResolvedValue(["route-1"]);
    trainIdsMock.mockResolvedValue(["train-1"]);

    const scoped = await coachService.list({ ...page, trainId: "train-9" }, ["station-1"]);
    expect(scoped.items).toEqual([]);
    expect(coachListMock).not.toHaveBeenCalled();
  });

  it("filters coaches by trains that serve assigned stations", async () => {
    routeIdsMock.mockResolvedValue(["route-1"]);
    trainIdsMock.mockResolvedValue(["train-1"]);

    await coachService.list({ ...page }, ["station-1"]);
    expect(coachListMock).toHaveBeenCalledWith(
      expect.objectContaining({ trainIds: ["train-1"] }),
    );
  });

  it("rejects a seat filter for a coach outside the station scope", async () => {
    routeIdsMock.mockResolvedValue(["route-1"]);
    trainIdsMock.mockResolvedValue(["train-1"]);
    coachIdsMock.mockResolvedValue(["coach-1"]);

    const scoped = await seatService.list({ ...page, coachId: "coach-9" }, ["station-1"]);
    expect(scoped.items).toEqual([]);
    expect(seatListMock).not.toHaveBeenCalled();
  });

  it("filters seats by coaches that serve assigned stations", async () => {
    routeIdsMock.mockResolvedValue(["route-1"]);
    trainIdsMock.mockResolvedValue(["train-1"]);
    coachIdsMock.mockResolvedValue(["coach-1"]);

    await seatService.list({ ...page }, ["station-1"]);
    expect(seatListMock).toHaveBeenCalledWith(
      expect.objectContaining({ coachIds: ["coach-1"] }),
    );
  });
});
