import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireAuthenticatedUserMock, listMock, getMock, removeMock } = vi.hoisted(
  () => ({
    requireAuthenticatedUserMock: vi.fn(),
    listMock: vi.fn(),
    getMock: vi.fn(),
    removeMock: vi.fn(),
  }),
);

vi.mock("@/lib/session", () => ({
  requireAuthenticatedUser: requireAuthenticatedUserMock,
}));

vi.mock("@/services/chat-conversation.service", () => ({
  chatConversationService: {
    list: listMock,
    get: getMock,
    remove: removeMock,
  },
}));

import { NextRequest } from "next/server";
import { NotFoundError, UnauthorizedError } from "@/lib/api-error";
import { DELETE, GET } from "@/app/api/v1/chat/conversations/route";

const user = {
  id: "user-a",
  email: "user-a@example.com",
  name: "User A",
  role: "PASSENGER",
  emailVerified: true,
};

const CONVERSATION_ID = "64b7f0c2a1b2c3d4e5f60718";

beforeEach(() => {
  requireAuthenticatedUserMock.mockReset();
  requireAuthenticatedUserMock.mockResolvedValue(user);
  listMock.mockReset();
  listMock.mockResolvedValue({
    items: [{ _id: CONVERSATION_ID, title: "React" }],
    meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
  });
  getMock.mockReset();
  getMock.mockResolvedValue({
    conversation: { _id: CONVERSATION_ID, title: "React" },
    messages: [],
  });
  removeMock.mockReset();
  removeMock.mockResolvedValue({ deleted: true });
});

describe("chat conversation routes", () => {
  it("rejects unauthenticated access with 401", async () => {
    requireAuthenticatedUserMock.mockRejectedValue(new UnauthorizedError());

    const response = await GET(
      new NextRequest("http://localhost/api/v1/chat/conversations"),
    );

    expect(response.status).toBe(401);
    expect(listMock).not.toHaveBeenCalled();
  });

  it("lists only the session user's conversations", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/v1/chat/conversations?page=1&limit=20"),
    );

    expect(response.status).toBe(200);
    expect(listMock).toHaveBeenCalledWith("user-a", { page: 1, limit: 20 });
  });

  it("loads one conversation through the session user", async () => {
    const response = await GET(
      new NextRequest(
        `http://localhost/api/v1/chat/conversations?id=${CONVERSATION_ID}`,
      ),
    );

    expect(response.status).toBe(200);
    expect(getMock).toHaveBeenCalledWith("user-a", CONVERSATION_ID);
  });

  it("reports another user's conversation as not found", async () => {
    getMock.mockRejectedValue(new NotFoundError("Conversation"));

    const response = await GET(
      new NextRequest(
        `http://localhost/api/v1/chat/conversations?id=${CONVERSATION_ID}`,
      ),
    );

    expect(response.status).toBe(404);
  });

  it("deletes an owned conversation", async () => {
    const response = await DELETE(
      new NextRequest(
        `http://localhost/api/v1/chat/conversations?id=${CONVERSATION_ID}`,
      ),
    );

    expect(response.status).toBe(200);
    expect(removeMock).toHaveBeenCalledWith("user-a", CONVERSATION_ID);
  });

  it("rejects an invalid conversation id before the service runs", async () => {
    const response = await DELETE(
      new NextRequest("http://localhost/api/v1/chat/conversations?id=bad"),
    );

    expect(response.status).toBe(422);
    expect(removeMock).not.toHaveBeenCalled();
  });
});
