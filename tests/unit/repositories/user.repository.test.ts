import { beforeEach, describe, expect, it, vi } from "vitest";

const { findOneAndUpdateMock } = vi.hoisted(() => ({
  findOneAndUpdateMock: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/user.model", () => ({
  UserProfileModel: { findOneAndUpdate: findOneAndUpdateMock },
}));

import { userRepository } from "@/repositories/user.repository";

beforeEach(() => {
  findOneAndUpdateMock.mockReset();
  findOneAndUpdateMock.mockReturnValue({
    lean: async () => ({ authUserId: "auth-user-1" }),
  });
});

describe("userRepository.createProfileIfMissing", () => {
  it("uses $setOnInsert only, so an existing profile is never overwritten", async () => {
    await userRepository.createProfileIfMissing("auth-user-1");

    expect(findOneAndUpdateMock).toHaveBeenCalledTimes(1);
    const [filter, update, options] = findOneAndUpdateMock.mock.calls[0];

    expect(filter).toEqual({ authUserId: "auth-user-1" });
    expect(update).toEqual({
      $setOnInsert: { authUserId: "auth-user-1", isActive: true, stationIds: [] },
    });
    expect(update.$set).toBeUndefined();
    expect(options).toMatchObject({ upsert: true });
  });

  it("is idempotent: repeated calls issue the same non-destructive upsert", async () => {
    await userRepository.createProfileIfMissing("auth-user-1");
    await userRepository.createProfileIfMissing("auth-user-1");

    expect(findOneAndUpdateMock).toHaveBeenCalledTimes(2);
    for (const [, update] of findOneAndUpdateMock.mock.calls) {
      expect(update.$set).toBeUndefined();
      expect(update.$setOnInsert.authUserId).toBe("auth-user-1");
    }
  });
});
