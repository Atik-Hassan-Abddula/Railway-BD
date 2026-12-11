import { beforeEach, describe, expect, it, vi } from "vitest";

const { findOneMock, findMock, countMock } = vi.hoisted(() => ({
  findOneMock: vi.fn(),
  findMock: vi.fn(),
  countMock: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/schedule.model", () => ({
  ScheduleModel: {
    findOne: findOneMock,
    find: findMock,
    countDocuments: countMock,
  },
}));

import { scheduleRepository } from "@/repositories/schedule.repository";

const DEPARTURE = new Date("2030-01-01T10:00:00Z");
const ARRIVAL = new Date("2030-01-01T16:00:00Z");
const DAY_START = new Date("2030-01-01T00:00:00+06:00");
const DAY_END = new Date("2030-01-02T00:00:00+06:00");

const chain = {
  sort: vi.fn(),
  skip: vi.fn(),
  limit: vi.fn(),
  lean: vi.fn(),
};

beforeEach(() => {
  findOneMock.mockReset();
  findOneMock.mockReturnValue({ lean: async () => null });

  findMock.mockReset();
  countMock.mockReset();
  chain.sort.mockReset().mockReturnValue(chain);
  chain.skip.mockReset().mockReturnValue(chain);
  chain.limit.mockReset().mockReturnValue(chain);
  chain.lean.mockReset().mockResolvedValue([{ _id: "schedule-1" }]);

  findMock.mockReturnValue(chain);
  countMock.mockResolvedValue(1);
});

describe("scheduleRepository.findOverlapping", () => {
  it("matches the same train in the time window and ignores cancelled/inactive schedules", async () => {
    await scheduleRepository.findOverlapping("train-1", DEPARTURE, ARRIVAL);

    const [filter] = findOneMock.mock.calls[0];
    expect(filter).toEqual({
      trainId: "train-1",
      status: { $ne: "CANCELLED" },
      isActive: { $ne: false },
      departureAt: { $lt: ARRIVAL },
      arrivalAt: { $gt: DEPARTURE },
    });
    expect(filter).not.toHaveProperty("_id");
  });

  it("excludes the schedule being edited", async () => {
    await scheduleRepository.findOverlapping("train-1", DEPARTURE, ARRIVAL, "schedule-1");

    const [filter] = findOneMock.mock.calls[0];
    expect(filter._id).toEqual({ $ne: "schedule-1" });
  });

  it("returns the conflicting schedule when one exists", async () => {
    findOneMock.mockReturnValueOnce({ lean: async () => ({ _id: "other" }) });

    await expect(
      scheduleRepository.findOverlapping("train-1", DEPARTURE, ARRIVAL),
    ).resolves.toEqual({ _id: "other" });
  });
});

describe("scheduleRepository.listPublicBoard", () => {
  function boardParams(
    overrides: Partial<Parameters<typeof scheduleRepository.listPublicBoard>[0]> = {},
  ): Parameters<typeof scheduleRepository.listPublicBoard>[0] {
    return {
      page: 1,
      limit: 6,
      dayStart: DAY_START,
      dayEnd: DAY_END,
      now: new Date("2029-12-31T00:00:00Z"),
      ...overrides,
    };
  }

  it("uses the Dhaka day window for a normal board", async () => {
    await scheduleRepository.listPublicBoard(boardParams());

    const [filter] = findMock.mock.calls[0];
    expect(filter).toEqual({
      status: { $ne: "CANCELLED" },
      isActive: { $ne: false },
      departureAt: { $gte: DAY_START, $lt: DAY_END },
    });
    expect(chain.sort).toHaveBeenCalledWith({ departureAt: 1 });
    expect(chain.limit).toHaveBeenCalledWith(6);
  });

  it("has no upper bound when dayEnd is null (next available)", async () => {
    await scheduleRepository.listPublicBoard(boardParams({ dayEnd: null }));

    const [filter] = findMock.mock.calls[0];
    expect(filter.departureAt).toEqual({ $gte: DAY_START });
  });

  it("never searches departures before now", async () => {
    const now = new Date("2030-01-01T12:00:00Z");
    await scheduleRepository.listPublicBoard(boardParams({ dayEnd: null, now }));

    const [filter] = findMock.mock.calls[0];
    expect(filter.departureAt).toEqual({ $gte: now });
  });
});

describe("scheduleRepository.listPublic", () => {
  function params(
    overrides: Partial<Parameters<typeof scheduleRepository.listPublic>[0]> = {},
  ): Parameters<typeof scheduleRepository.listPublic>[0] {
    return {
      page: 1,
      limit: 20,
      routeIds: ["route-1"],
      trainIds: ["train-1"],
      dayStart: DAY_START,
      dayEnd: DAY_END,
      now: new Date("2029-12-31T00:00:00Z"),
      ...overrides,
    };
  }

  it("excludes cancelled/inactive schedules and uses the Dhaka day window", async () => {
    await scheduleRepository.listPublic(params());

    const [filter] = findMock.mock.calls[0];
    expect(filter).toEqual({
      routeId: { $in: ["route-1"] },
      trainId: { $in: ["train-1"] },
      status: { $ne: "CANCELLED" },
      isActive: { $ne: false },
      departureAt: { $gte: DAY_START, $lt: DAY_END },
    });
    expect(chain.sort).toHaveBeenCalledWith({ departureAt: 1 });
  });

  it("never searches departures before now", async () => {
    const now = new Date("2030-01-01T12:00:00Z");

    await scheduleRepository.listPublic(params({ now }));

    const [filter] = findMock.mock.calls[0];
    expect(filter.departureAt).toEqual({ $gte: now, $lt: DAY_END });
  });

  it("keeps the day start when it is later than now", async () => {
    await scheduleRepository.listPublic(params({ now: new Date("2029-01-01T00:00:00Z") }));

    const [filter] = findMock.mock.calls[0];
    expect(filter.departureAt.$gte).toEqual(DAY_START);
  });

  it("returns an empty page without querying when there are no routes or trains", async () => {
    const result = await scheduleRepository.listPublic(params({ routeIds: [] }));

    expect(result.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
    expect(findMock).not.toHaveBeenCalled();
  });

  it("applies pagination and exposes _id on rows", async () => {
    const result = await scheduleRepository.listPublic(params({ page: 2, limit: 5 }));

    expect(chain.skip).toHaveBeenCalledWith(5);
    expect(chain.limit).toHaveBeenCalledWith(5);
    expect(result.items[0]._id).toBe("schedule-1");
  });
});
