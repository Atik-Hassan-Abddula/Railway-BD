import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** One saved chatbot conversation, always owned by a Better Auth user. */
const chatConversationSchema = new Schema(
  {
    /** Better Auth user id. Never accepted from the client. */
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "chat_conversations" },
);

chatConversationSchema.index({ userId: 1, lastMessageAt: -1 });

export type ChatConversation = InferSchemaType<typeof chatConversationSchema>;

export const ChatConversationModel: Model<ChatConversation> =
  (models.ChatConversation as Model<ChatConversation> | undefined) ??
  model<ChatConversation>("ChatConversation", chatConversationSchema);
