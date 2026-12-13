import { NotFoundError } from "@/lib/api-error";
import { chatConversationRepository } from "@/repositories/chat-conversation.repository";

const CONVERSATION_MESSAGE_LIMIT = 100;

function toConversationSummary(conversation: {
  _id: unknown;
  title: string;
  lastMessageAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    _id: String(conversation._id),
    title: conversation.title,
    lastMessageAt: conversation.lastMessageAt ?? null,
    createdAt: conversation.createdAt ?? null,
    updatedAt: conversation.updatedAt ?? null,
  };
}

export const chatConversationService = {
  async list(userId: string, params: { page: number; limit: number }) {
    const result = await chatConversationRepository.listForUser(userId, params);
    return {
      items: result.items.map(toConversationSummary),
      meta: result.meta,
    };
  },

  async get(userId: string, id: string) {
    const conversation = await chatConversationRepository.findByIdForUser(id, userId);
    if (!conversation) throw new NotFoundError("Conversation");

    const messages = await chatConversationRepository.listMessages(
      id,
      userId,
      CONVERSATION_MESSAGE_LIMIT,
    );

    return {
      conversation: toConversationSummary(conversation),
      messages: messages.map((message) => ({
        _id: String(message._id),
        role: message.role,
        content: message.content,
        createdAt: message.createdAt,
      })),
    };
  },

  async remove(userId: string, id: string) {
    const deleted = await chatConversationRepository.deleteForUser(id, userId);
    if (!deleted) throw new NotFoundError("Conversation");
    return { deleted: true };
  },
};
