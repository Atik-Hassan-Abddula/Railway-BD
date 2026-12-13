import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** A single persisted turn belonging to one chatbot conversation. */
const chatMessageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "ChatConversation",
      required: true,
      index: true,
    },
    /** Denormalized Better Auth owner id for every ownership check. */
    userId: { type: String, required: true, index: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 12_000 },
  },
  { timestamps: true, collection: "chat_messages" },
);

chatMessageSchema.index({ conversationId: 1, createdAt: 1 });
chatMessageSchema.index({ userId: 1, createdAt: -1 });

export type ChatMessageDocument = InferSchemaType<typeof chatMessageSchema>;

export const ChatMessageModel: Model<ChatMessageDocument> =
  (models.ChatMessage as Model<ChatMessageDocument> | undefined) ??
  model<ChatMessageDocument>("ChatMessage", chatMessageSchema);
