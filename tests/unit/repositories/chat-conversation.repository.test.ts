import { beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";

const {
  conversationFindOneMock,
  conversationFindMock,
  conversationCountMock,
  conversationDeleteOneMock,
  conversationUpdateMock,
  conversationCreateMock,
  messageFindMock,
  messageInsertManyMock,
  messageDeleteManyMock,
} = vi.hoisted(() => ({
  conversationFindOneMock: vi.fn(),
  conversationFindMock: vi.fn(),
  conversationCountMock: vi.fn(),
  conversationDeleteOneMock: vi.fn(),
  conversationUpdateMock: vi.fn(),
  conversationCreateMock: vi.fn(),
  messageFindMock: vi.fn(),
  messageInsertManyMock: vi.fn(),
  messageDeleteManyMock: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/chat-conversation.model", () => ({
  ChatConversationModel: {
    findOne: conversationFindOneMock,
    find: conversationFindMock,
    countDocuments: conversationCountMock,
    deleteOne: conversationDeleteOneMock,
    findOneAndUpdate: conversationUpdateMock,
    create: conversationCreateMock,
  },
}));

vi.mock("@/models/chat-message.model", () => ({
  ChatMessageModel: {
    find: messageFindMock,
    insertMany: messageInsertManyMock,
    deleteMany: messageDeleteManyMock,
  },
}));

import { chatConversationRepository } from "@/repositories/chat-conversation.repository";

const CONVERSATION_ID = "64b7f0c2a1b2c3d4e5f60718";

function queryChain(result: unknown) {
  const chain = {
    sort: vi.fn(() => chain),
    skip: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    lean: vi.fn(async () => result),
  };
  return chain;
}

beforeEach(() => {
  conversationFindOneMock.mockReset();
  conversationFindMock.mockReset();
  conversationCountMock.mockReset();
  conversationDeleteOneMock.mockReset();
  conversationUpdateMock.mockReset();
  conversationCreateMock.mockReset();
  messageFindMock.mockReset();
  messageInsertManyMock.mockReset();
  messageDeleteManyMock.mockReset();

  conversationFindOneMock.mockReturnValue({ lean: async () => null });
  conversationFindMock.mockReturnValue(queryChain([]));
  conversationCountMock.mockResolvedValue(0);
  conversationDeleteOneMock.mockResolvedValue({ deletedCount: 1 });
  conversationUpdateMock.mockReturnValue({ lean: async () => ({}) });
  conversationCreateMock.mockResolvedValue({ _id: new Types.ObjectId() });
  messageFindMock.mockReturnValue(queryChain([]));
  messageInsertManyMock.mockResolvedValue([]);
  messageDeleteManyMock.mockResolvedValue({ deletedCount: 2 });
});

describe("chatConversationRepository ownership", () => {
  it("reads a conversation by id and owner", async () => {
    await chatConversationRepository.findByIdForUser(CONVERSATION_ID, "user-a");

    expect(conversationFindOneMock).toHaveBeenCalledWith({
      _id: CONVERSATION_ID,
      userId: "user-a",
    });
  });

  it("lists and counts only the owner's conversations", async () => {
    await chatConversationRepository.listForUser("user-a", { page: 1, limit: 20 });

    expect(conversationFindMock).toHaveBeenCalledWith({ userId: "user-a" });
    expect(conversationCountMock).toHaveBeenCalledWith({ userId: "user-a" });
  });

  it("deletes the conversation and its messages only for the owner", async () => {
    await expect(
      chatConversationRepository.deleteForUser(CONVERSATION_ID, "user-a"),
    ).resolves.toBe(true);

    expect(conversationDeleteOneMock).toHaveBeenCalledWith({
      _id: CONVERSATION_ID,
      userId: "user-a",
    });
    expect(messageDeleteManyMock).toHaveBeenCalledWith({
      conversationId: CONVERSATION_ID,
      userId: "user-a",
    });
  });

  it("does not delete messages when the conversation is not owned", async () => {
    conversationDeleteOneMock.mockResolvedValue({ deletedCount: 0 });

    await expect(
      chatConversationRepository.deleteForUser(CONVERSATION_ID, "user-b"),
    ).resolves.toBe(false);

    expect(messageDeleteManyMock).not.toHaveBeenCalled();
  });

  it("reads recent messages with both conversation and owner filters", async () => {
    await chatConversationRepository.listRecentMessages(
      CONVERSATION_ID,
      "user-a",
      19,
    );

    expect(messageFindMock).toHaveBeenCalledWith({
      conversationId: CONVERSATION_ID,
      userId: "user-a",
    });
  });

  it("writes messages with the server-side owner id", async () => {
    await chatConversationRepository.appendMessages(CONVERSATION_ID, "user-a", [
      { role: "user", content: "Hello" },
    ]);

    const [docs] = messageInsertManyMock.mock.calls[0];
    expect(docs[0].userId).toBe("user-a");
    expect(String(docs[0].conversationId)).toBe(CONVERSATION_ID);
  });
});
