import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** A useful, non-sensitive fact the user asked the assistant to remember. */
const chatMemorySchema = new Schema(
  {
    /** Better Auth user id. Memories are never shared across accounts. */
    userId: { type: String, required: true, index: true },
    content: { type: String, required: true, trim: true, maxlength: 300 },
  },
  { timestamps: true, collection: "chat_memories" },
);

chatMemorySchema.index({ userId: 1, createdAt: -1 });

export type ChatMemory = InferSchemaType<typeof chatMemorySchema>;

export const ChatMemoryModel: Model<ChatMemory> =
  (models.ChatMemory as Model<ChatMemory> | undefined) ??
  model<ChatMemory>("ChatMemory", chatMemorySchema);
