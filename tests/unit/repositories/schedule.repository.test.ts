import { beforeEach, describe, expect, it, vi } from "vitest";

const { findOneMock } = vi.hoisted(() => ({ findOneMock: vi.fn() }));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/schedule.model", () => ({
  ScheduleModel: { findOne: findOneMock },
}));

import { scheduleRepository } from "@/repositories/schedule.repository";

const DEPARTURE = new Date("2030-01-01T10:00:00Z");
const ARRIVAL = new Date("2030-01-01T16:00:00Z");

beforeEach(() => {
  findOneMock.mockReset();
  findOneMock.mockReturnValue({ lean: async () => null });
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
