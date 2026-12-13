import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  settingsFindOneMock,
  settingsUpdateMock,
  memoryFindMock,
  memoryFindOneMock,
  memoryCreateMock,
  memoryFindOneAndDeleteMock,
  memoryDeleteManyMock,
  memoryCountMock,
} = vi.hoisted(() => ({
  settingsFindOneMock: vi.fn(),
  settingsUpdateMock: vi.fn(),
  memoryFindMock: vi.fn(),
  memoryFindOneMock: vi.fn(),
  memoryCreateMock: vi.fn(),
  memoryFindOneAndDeleteMock: vi.fn(),
  memoryDeleteManyMock: vi.fn(),
  memoryCountMock: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/chat-memory.model", () => ({
  ChatMemoryModel: {
    find: memoryFindMock,
    findOne: memoryFindOneMock,
    create: memoryCreateMock,
    findOneAndDelete: memoryFindOneAndDeleteMock,
    deleteMany: memoryDeleteManyMock,
    countDocuments: memoryCountMock,
  },
}));

vi.mock("@/models/chat-user-settings.model", () => ({
  ChatUserSettingsModel: {
    findOne: settingsFindOneMock,
    findOneAndUpdate: settingsUpdateMock,
  },
}));

import { chatMemoryRepository } from "@/repositories/chat-memory.repository";

function queryChain(result: unknown) {
  const chain = {
    sort: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    lean: vi.fn(async () => result),
  };
  return chain;
}

beforeEach(() => {
  settingsFindOneMock.mockReset();
  settingsFindOneMock.mockReturnValue({ lean: async () => null });
  settingsUpdateMock.mockReset();
  settingsUpdateMock.mockReturnValue({ lean: async () => ({ memoryEnabled: false }) });
  memoryFindMock.mockReset();
  memoryFindMock.mockReturnValue(queryChain([]));
  memoryFindOneMock.mockReset();
  memoryFindOneMock.mockReturnValue({ lean: async () => null });
  memoryCreateMock.mockReset();
  memoryCreateMock.mockResolvedValue({ _id: "memory-1" });
  memoryFindOneAndDeleteMock.mockReset();
  memoryFindOneAndDeleteMock.mockReturnValue({ lean: async () => null });
  memoryDeleteManyMock.mockReset();
  memoryDeleteManyMock.mockResolvedValue({ deletedCount: 2 });
  memoryCountMock.mockReset();
  memoryCountMock.mockResolvedValue(0);
});

describe("chatMemoryRepository ownership", () => {
  it("reads settings by the authenticated user", async () => {
    await chatMemoryRepository.getSettings("user-a");
    expect(settingsFindOneMock).toHaveBeenCalledWith({ userId: "user-a" });
  });

  it("upserts the memory switch by the authenticated user", async () => {
    await chatMemoryRepository.setMemoryEnabled("user-a", false);

    expect(settingsUpdateMock).toHaveBeenCalledWith(
      { userId: "user-a" },
      { $set: { memoryEnabled: false } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
  });

  it("lists memories only for the authenticated user", async () => {
    await chatMemoryRepository.list("user-a", 12);
    expect(memoryFindMock).toHaveBeenCalledWith({ userId: "user-a" });
  });

  it("deletes only a memory owned by the authenticated user", async () => {
    await chatMemoryRepository.deleteOne("user-a", "memory-1");

    expect(memoryFindOneAndDeleteMock).toHaveBeenCalledWith({
      _id: "memory-1",
      userId: "user-a",
    });
  });

  it("clears memories only for the authenticated user", async () => {
    await chatMemoryRepository.deleteAll("user-a");
    expect(memoryDeleteManyMock).toHaveBeenCalledWith({ userId: "user-a" });
  });

  it("counts memories only for the authenticated user", async () => {
    await chatMemoryRepository.count("user-a");
    expect(memoryCountMock).toHaveBeenCalledWith({ userId: "user-a" });
  });
});
