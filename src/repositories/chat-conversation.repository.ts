import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import {
  ChatConversationModel,
  type ChatConversation,
} from "@/models/chat-conversation.model";
import { ChatMessageModel } from "@/models/chat-message.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface ConversationListParams {
  page: number;
  limit: number;
}

interface NewChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Every query includes the authenticated user id. A conversation id alone is
 * never enough to read or write a row.
 */
export const chatConversationRepository = {
  async create(userId: string, title: string) {
    await connectToDatabase();
    return ChatConversationModel.create({
      userId,
      title,
      lastMessageAt: new Date(),
    });
  },

  async findByIdForUser(id: string, userId: string) {
    await connectToDatabase();
    return ChatConversationModel.findOne({ _id: id, userId }).lean();
  },

  async listForUser(userId: string, params: ConversationListParams) {
    await connectToDatabase();
    const filter = { userId };
    const [items, total] = await Promise.all([
      ChatConversationModel.find(filter)
        .sort({ lastMessageAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      ChatConversationModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async touch(id: string, userId: string, at: Date = new Date()) {
    await connectToDatabase();
    return ChatConversationModel.findOneAndUpdate(
      { _id: id, userId },
      { $set: { lastMessageAt: at } },
      { new: true },
    ).lean();
  },

  async deleteForUser(id: string, userId: string) {
    await connectToDatabase();
    const result = await ChatConversationModel.deleteOne({ _id: id, userId });
    if (result.deletedCount > 0) {
      await ChatMessageModel.deleteMany({ conversationId: id, userId });
    }
    return result.deletedCount > 0;
  },

  async appendMessages(
    conversationId: string,
    userId: string,
    messages: NewChatMessage[],
  ) {
    await connectToDatabase();
    return ChatMessageModel.insertMany(
      messages.map((message) => ({
        ...message,
        conversationId: new Types.ObjectId(conversationId),
        userId,
      })),
    );
  },

  /** Latest messages for model context, returned oldest-first. */
  async listRecentMessages(conversationId: string, userId: string, limit: number) {
    await connectToDatabase();
    const items = await ChatMessageModel.find({ conversationId, userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return items.reverse();
  },

  /** Oldest-first history for the conversation viewer. */
  async listMessages(conversationId: string, userId: string, limit: number) {
    await connectToDatabase();
    return ChatMessageModel.find({ conversationId, userId })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean();
  },
};

export type ChatConversationRecord = ChatConversation;
