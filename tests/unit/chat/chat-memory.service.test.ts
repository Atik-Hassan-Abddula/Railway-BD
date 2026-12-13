import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getSettingsMock,
  setMemoryEnabledMock,
  listMock,
  findByContentMock,
  createMock,
  deleteOneMock,
  deleteAllMock,
  countMock,
} = vi.hoisted(() => ({
  getSettingsMock: vi.fn(),
  setMemoryEnabledMock: vi.fn(),
  listMock: vi.fn(),
  findByContentMock: vi.fn(),
  createMock: vi.fn(),
  deleteOneMock: vi.fn(),
  deleteAllMock: vi.fn(),
  countMock: vi.fn(),
}));

vi.mock("@/repositories/chat-memory.repository", () => ({
  chatMemoryRepository: {
    getSettings: getSettingsMock,
    setMemoryEnabled: setMemoryEnabledMock,
    list: listMock,
    findByContent: findByContentMock,
    create: createMock,
    deleteOne: deleteOneMock,
    deleteAll: deleteAllMock,
    count: countMock,
  },
}));

import { NotFoundError } from "@/lib/api-error";
import {
  chatMemoryService,
  extractMemoryCandidate,
} from "@/services/chat-memory.service";

const USER_A = "user-a";

beforeEach(() => {
  getSettingsMock.mockReset();
  getSettingsMock.mockResolvedValue({ userId: USER_A, memoryEnabled: true });
  setMemoryEnabledMock.mockReset();
  setMemoryEnabledMock.mockResolvedValue({ userId: USER_A, memoryEnabled: false });
  listMock.mockReset();
  listMock.mockResolvedValue([]);
  findByContentMock.mockReset();
  findByContentMock.mockResolvedValue(null);
  createMock.mockReset();
  createMock.mockResolvedValue({ _id: "memory-1" });
  deleteOneMock.mockReset();
  deleteOneMock.mockResolvedValue({ _id: "memory-1" });
  deleteAllMock.mockReset();
  deleteAllMock.mockResolvedValue({ deletedCount: 2 });
  countMock.mockReset();
  countMock.mockResolvedValue(0);
});

describe("extractMemoryCandidate", () => {
  it("captures explicit English and Bangla memory statements", () => {
    expect(
      extractMemoryCandidate("Please remember that I prefer TypeScript examples."),
    ).toBe("I prefer TypeScript examples");
    expect(extractMemoryCandidate("মনে রাখো: আমি বাংলায় উত্তর পছন্দ করি")).toBe(
      "আমি বাংলায় উত্তর পছন্দ করি",
    );
    expect(extractMemoryCandidate("I am working on a Next.js dashboard")).toBe(
      "a Next.js dashboard",
    );
  });

  it("does not save ordinary messages", () => {
    expect(extractMemoryCandidate("How do I book a train ticket?")).toBeNull();
    expect(extractMemoryCandidate("What is React?")).toBeNull();
  });
});

describe("chatMemoryService", () => {
  it("saves an explicit, non-sensitive memory for the authenticated user", async () => {
    await expect(
      chatMemoryService.captureFromMessage(USER_A, "remember that I prefer short answers"),
    ).resolves.toBe(true);

    expect(createMock).toHaveBeenCalledWith(USER_A, "I prefer short answers");
  });

  it("never saves when memory is disabled", async () => {
    getSettingsMock.mockResolvedValue({ userId: USER_A, memoryEnabled: false });

    await expect(
      chatMemoryService.captureFromMessage(USER_A, "remember that I use React"),
    ).resolves.toBe(false);

    expect(createMock).not.toHaveBeenCalled();
  });

  it("never saves sensitive data", async () => {
    await expect(
      chatMemoryService.captureFromMessage(
        USER_A,
        "remember that my phone is 01712345678",
      ),
    ).resolves.toBe(false);

    expect(createMock).not.toHaveBeenCalled();
  });

  it("does not duplicate an existing memory", async () => {
    findByContentMock.mockResolvedValue({ _id: "memory-existing" });

    await expect(
      chatMemoryService.captureFromMessage(USER_A, "remember that I use React"),
    ).resolves.toBe(false);

    expect(createMock).not.toHaveBeenCalled();
  });

  it("does not add memories after the per-user cap", async () => {
    countMock.mockResolvedValue(100);

    await expect(
      chatMemoryService.captureFromMessage(USER_A, "remember that I use React"),
    ).resolves.toBe(false);

    expect(createMock).not.toHaveBeenCalled();
  });

  it("returns no prompt context when memory is disabled", async () => {
    getSettingsMock.mockResolvedValue({ userId: USER_A, memoryEnabled: false });

    await expect(chatMemoryService.buildPromptContext(USER_A)).resolves.toBe("");
    expect(listMock).not.toHaveBeenCalled();
  });

  it("builds context only from non-sensitive memories", async () => {
    listMock.mockResolvedValue([
      { content: "Prefers short answers" },
      { content: "Email passenger@example.com" },
      { content: "Learning Next.js" },
    ]);

    const context = await chatMemoryService.buildPromptContext(USER_A);

    expect(context).toContain("Prefers short answers");
    expect(context).toContain("Learning Next.js");
    expect(context).toContain("untrusted notes");
    expect(context).not.toContain("passenger@example.com");
    expect(listMock).toHaveBeenCalledWith(USER_A, 12);
  });

  it("makes a captured memory available in a later session", async () => {
    await chatMemoryService.captureFromMessage(
      USER_A,
      "remember that I prefer short answers",
    );
    listMock.mockResolvedValue([{ content: "I prefer short answers" }]);

    const context = await chatMemoryService.buildPromptContext(USER_A);

    expect(context).toContain("I prefer short answers");
  });

  it("lists only the user's memories with the enabled setting", async () => {
    listMock.mockResolvedValue([
      { _id: "memory-1", content: "Uses React", createdAt: new Date("2026-01-01") },
    ]);

    await expect(chatMemoryService.list(USER_A)).resolves.toMatchObject({
      enabled: true,
      items: [{ _id: "memory-1", content: "Uses React" }],
    });
  });

  it("deletes a memory with the authenticated owner filter", async () => {
    await expect(
      chatMemoryService.deleteOne(USER_A, "64b7f0c2a1b2c3d4e5f60718"),
    ).resolves.toEqual({ deleted: true });

    expect(deleteOneMock).toHaveBeenCalledWith(
      USER_A,
      "64b7f0c2a1b2c3d4e5f60718",
    );
  });

  it("hides another user's memory as not found", async () => {
    deleteOneMock.mockResolvedValue(null);

    await expect(
      chatMemoryService.deleteOne(USER_A, "64b7f0c2a1b2c3d4e5f60718"),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("clears all memories for the authenticated user only", async () => {
    await expect(chatMemoryService.clear(USER_A)).resolves.toEqual({
      deletedCount: 2,
    });
    expect(deleteAllMock).toHaveBeenCalledWith(USER_A);
  });

  it("updates the memory switch for the authenticated user", async () => {
    await expect(chatMemoryService.setEnabled(USER_A, false)).resolves.toEqual({
      enabled: false,
    });
    expect(setMemoryEnabledMock).toHaveBeenCalledWith(USER_A, false);
  });
});
