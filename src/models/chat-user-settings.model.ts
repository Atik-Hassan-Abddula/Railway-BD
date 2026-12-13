import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Per-user chatbot preferences, currently the long-term memory switch. */
const chatUserSettingsSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    memoryEnabled: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "chat_user_settings" },
);

export type ChatUserSettings = InferSchemaType<typeof chatUserSettingsSchema>;

export const ChatUserSettingsModel: Model<ChatUserSettings> =
  (models.ChatUserSettings as Model<ChatUserSettings> | undefined) ??
  model<ChatUserSettings>("ChatUserSettings", chatUserSettingsSchema);
