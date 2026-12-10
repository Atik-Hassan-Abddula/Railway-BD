import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMock, countMock } = vi.hoisted(() => ({
  findMock: vi.fn(),
  countMock: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/station.model", () => ({
  StationModel: { find: findMock, countDocuments: countMock },
}));

import { stationRepository } from "@/repositories/station.repository";

const chain = {
  select: vi.fn(),
  sort: vi.fn(),
  skip: vi.fn(),
  limit: vi.fn(),
  lean: vi.fn(),
};

beforeEach(() => {
  findMock.mockReset();
  countMock.mockReset();

  chain.select.mockReset().mockReturnValue(chain);
  chain.sort.mockReset().mockReturnValue(chain);
  chain.skip.mockReset().mockReturnValue(chain);
  chain.limit.mockReset().mockReturnValue(chain);
  chain.lean
    .mockReset()
    .mockResolvedValue([{ _id: "station-1", code: "DAC", name: "Dhaka" }]);

  findMock.mockReturnValue(chain);
  countMock.mockResolvedValue(1);
});

describe("stationRepository.listPublic", () => {
  it("filters active stations and projects display fields only", async () => {
    await stationRepository.listPublic({ page: 1, limit: 20 });

    const [filter] = findMock.mock.calls[0];
    expect(filter).toEqual({ isActive: { $ne: false } });
    expect(chain.select).toHaveBeenCalledWith("code name district division");
    expect(chain.sort).toHaveBeenCalledWith({ name: 1 });
  });

  it("searches name, code and district without dropping the active filter", async () => {
    await stationRepository.listPublic({ page: 1, limit: 10, search: "dhaka" });

    const [filter] = findMock.mock.calls[0];
    expect(filter.isActive).toEqual({ $ne: false });
    expect(filter.$or).toHaveLength(3);

    for (const condition of filter.$or as Record<string, RegExp>[]) {
      const regex = Object.values(condition)[0];
      expect(regex.test("Dhaka")).toBe(true);
    }

    expect(chain.skip).toHaveBeenCalledWith(0);
    expect(chain.limit).toHaveBeenCalledWith(10);
  });

  it("returns pagination metadata", async () => {
    const result = await stationRepository.listPublic({ page: 2, limit: 10 });

    expect(result.meta).toEqual({ page: 2, limit: 10, total: 1, totalPages: 1 });
    expect(chain.skip).toHaveBeenCalledWith(10);
  });
});
