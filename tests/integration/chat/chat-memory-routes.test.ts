import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireAuthenticatedUserMock,
  listMock,
  setEnabledMock,
  deleteOneMock,
  clearMock,
} = vi.hoisted(() => ({
  requireAuthenticatedUserMock: vi.fn(),
  listMock: vi.fn(),
  setEnabledMock: vi.fn(),
  deleteOneMock: vi.fn(),
  clearMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireAuthenticatedUser: requireAuthenticatedUserMock,
}));

vi.mock("@/services/chat-memory.service", () => ({
  chatMemoryService: {
    list: listMock,
    setEnabled: setEnabledMock,
    deleteOne: deleteOneMock,
    clear: clearMock,
  },
}));

import { NextRequest } from "next/server";
import { UnauthorizedError } from "@/lib/api-error";
import { DELETE, GET, PATCH } from "@/app/api/v1/chat/memories/route";

const user = {
  id: "user-a",
  email: "user-a@example.com",
  name: "User A",
  role: "PASSENGER",
  emailVerified: true,
};

const MEMORY_ID = "64b7f0c2a1b2c3d4e5f60718";

beforeEach(() => {
  requireAuthenticatedUserMock.mockReset();
  requireAuthenticatedUserMock.mockResolvedValue(user);
  listMock.mockReset();
  listMock.mockResolvedValue({ enabled: true, items: [] });
  setEnabledMock.mockReset();
  setEnabledMock.mockResolvedValue({ enabled: false });
  deleteOneMock.mockReset();
  deleteOneMock.mockResolvedValue({ deleted: true });
  clearMock.mockReset();
  clearMock.mockResolvedValue({ deletedCount: 2 });
});

describe("chat memory routes", () => {
  it("rejects unauthenticated access with 401", async () => {
    requireAuthenticatedUserMock.mockRejectedValue(new UnauthorizedError());

    const response = await GET(
      new NextRequest("http://localhost/api/v1/chat/memories"),
    );

    expect(response.status).toBe(401);
    expect(listMock).not.toHaveBeenCalled();
  });

  it("lists memories using only the server session user", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/v1/chat/memories"),
    );

    expect(response.status).toBe(200);
    expect(listMock).toHaveBeenCalledWith("user-a");
  });

  it("updates the memory switch with the session user, ignoring client userId", async () => {
    const response = await PATCH(
      new NextRequest("http://localhost/api/v1/chat/memories", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: false, userId: "user-b" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(setEnabledMock).toHaveBeenCalledWith("user-a", false);
  });

  it("deletes one owned memory", async () => {
    const response = await DELETE(
      new NextRequest(`http://localhost/api/v1/chat/memories?id=${MEMORY_ID}`),
    );

    expect(response.status).toBe(200);
    expect(deleteOneMock).toHaveBeenCalledWith("user-a", MEMORY_ID);
  });

  it("clears all memories for the session user", async () => {
    const response = await DELETE(
      new NextRequest("http://localhost/api/v1/chat/memories?all=true"),
    );

    expect(response.status).toBe(200);
    expect(clearMock).toHaveBeenCalledWith("user-a");
  });

  it("rejects an invalid memory id before the service runs", async () => {
    const response = await DELETE(
      new NextRequest("http://localhost/api/v1/chat/memories?id=not-an-id"),
    );

    expect(response.status).toBe(422);
    expect(deleteOneMock).not.toHaveBeenCalled();
  });
});
