import { z } from "zod";
import {
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_MAX_MESSAGES,
  CHAT_MAX_TOTAL_LENGTH,
} from "@/lib/chat";
import { objectIdSchema } from "@/validations/common.schema";

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(
      CHAT_MAX_MESSAGE_LENGTH,
      `Message must be at most ${CHAT_MAX_MESSAGE_LENGTH} characters`,
    ),
});

/**
 * Chat request. The last turn must be the user's so the assistant always has
 * something to answer, and the whole history is size-limited. Anonymous users
 * send history; signed-in users may attach it to one owned conversation.
 */
export const chatRequestSchema = z
  .object({
    messages: z.array(chatMessageSchema).min(1).max(CHAT_MAX_MESSAGES),
    conversationId: objectIdSchema.optional(),
  })
  .refine((data) => data.messages[data.messages.length - 1]?.role === "user", {
    message: "The last message must be from the user",
    path: ["messages"],
  })
  .refine(
    (data) =>
      data.messages.reduce((total, message) => total + message.content.length, 0) <=
      CHAT_MAX_TOTAL_LENGTH,
    {
      message: `Conversation must be at most ${CHAT_MAX_TOTAL_LENGTH} characters`,
      path: ["messages"],
    },
  );

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;

export const chatMemorySettingsSchema = z.object({
  enabled: z.boolean(),
});

export type ChatMemorySettingsInput = z.infer<typeof chatMemorySettingsSchema>;
