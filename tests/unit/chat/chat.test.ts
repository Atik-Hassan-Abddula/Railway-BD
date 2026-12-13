import { describe, expect, it } from "vitest";
import {
  CHAT_CLIENT_HISTORY_MESSAGES,
  CHAT_ERROR_CODES,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_MAX_MESSAGES,
  chatRateLimitMessage,
  containsSensitiveChatData,
  formatRetryDelay,
  formatRetryDelayBangla,
  geminiQuotaMessage,
  toGeminiContents,
  trimChatHistory,
  type ChatMessage,
} from "@/lib/chat";
import { chatRequestSchema } from "@/validations/chat.schema";

describe("toGeminiContents", () => {
  it("maps assistant messages to the Gemini model role", () => {
    const contents = toGeminiContents([
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi, how can I help?" },
      { role: "user", content: "How do I book?" },
    ]);

    expect(contents).toEqual([
      { role: "user", parts: [{ text: "Hello" }] },
      { role: "model", parts: [{ text: "Hi, how can I help?" }] },
      { role: "user", parts: [{ text: "How do I book?" }] },
    ]);
  });

  it("merges consecutive messages with the same role", () => {
    const contents = toGeminiContents([
      { role: "user", content: "First" },
      { role: "user", content: "Second" },
      { role: "assistant", content: "Reply" },
      { role: "assistant", content: "More" },
      { role: "user", content: "Third" },
    ]);

    expect(contents).toEqual([
      { role: "user", parts: [{ text: "First\n\nSecond" }] },
      { role: "model", parts: [{ text: "Reply\n\nMore" }] },
      { role: "user", parts: [{ text: "Third" }] },
    ]);
  });

  it("drops leading model messages and blank content", () => {
    const contents = toGeminiContents([
      { role: "assistant", content: "Welcome" },
      { role: "user", content: "   " },
      { role: "user", content: "Real question" },
    ]);

    expect(contents).toEqual([
      { role: "user", parts: [{ text: "Real question" }] },
    ]);
  });
});

describe("trimChatHistory", () => {
  it("keeps the most recent messages by default", () => {
    const messages: ChatMessage[] = Array.from(
      { length: CHAT_CLIENT_HISTORY_MESSAGES + 4 },
      (_, index) => ({
        role: index % 2 === 0 ? "user" : "assistant",
        content: `message-${index}`,
      }),
    );

    const trimmed = trimChatHistory(messages);

    expect(trimmed).toHaveLength(CHAT_CLIENT_HISTORY_MESSAGES);
    expect(trimmed[0].content).toBe("message-4");
    expect(trimmed[trimmed.length - 1].content).toBe(
      `message-${CHAT_CLIENT_HISTORY_MESSAGES + 3}`,
    );
  });
});

describe("containsSensitiveChatData", () => {
  it.each([
    "My phone is 01712345678",
    "Call +880 1712 345678",
    "Email me at passenger@example.com",
    "Booking RB-20261209-K4M2Q",
    "Booking 64b7f0c2a1b2c3d4e5f60718",
    "Card 4111 1111 1111 1111",
    "Authorization: Bearer abcdefghijklmnop",
    "token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop",
    "My name is Rahim",
    "Passenger name: Karim",
    "NID: 1234567890123",
    "password: hunter2",
  ])("blocks personal or secret data: %s", (value) => {
    expect(containsSensitiveChatData(value)).toBe(true);
  });

  it.each([
    "হ্যালো",
    "তুমি কে?",
    "তুমি কি কি সাহায্য করতে পারো?",
    "বাংলাদেশের রাজধানী কোথায়?",
    "JavaScript কী?",
    "Explain React in simple English.",
    "Write an email for me.",
    "How can you help me?",
    "Explain Next.js.",
    "How can I book a train ticket?",
    "আমি কীভাবে ট্রেনের টিকিট বুক করব?",
    "How can I find train schedules?",
    "How do I book a ticket?",
    "Are there trains on 2026-12-13 at 10:30?",
    "What is the fare from Dhaka to Chattogram?",
    "How many seats are available?",
    "What is 123456789 + 1?",
    "Explain photosynthesis simply.",
    "How do I solve 2x + 3 = 11?",
    "ami kivabe train ticket book korbo?",
    "ট্রেনের সময়সূচি কীভাবে দেখব?",
  ])("allows ordinary conversation and travel questions: %s", (value) => {
    expect(containsSensitiveChatData(value)).toBe(false);
  });
});

describe("retry messaging", () => {
  it("formats delays only when a real value exists", () => {
    expect(formatRetryDelay(5400)).toBe("1h 30m");
    expect(formatRetryDelayBangla(5400)).toBe("১ ঘণ্টা ৩০ মিনিট");
    expect(formatRetryDelay(null)).toBeNull();
    expect(formatRetryDelayBangla(0)).toBeNull();
    expect(formatRetryDelay(Number.NaN)).toBeNull();
  });

  it("keeps app rate limits separate from Gemini quota", () => {
    expect(CHAT_ERROR_CODES.APP_RATE_LIMITED).not.toBe(
      CHAT_ERROR_CODES.GEMINI_QUOTA_EXHAUSTED,
    );

    const appMessage = chatRateLimitMessage(30);
    expect(appMessage).toContain("Too many chat messages");
    expect(appMessage).toContain("অনেকগুলো বার্তা");
    expect(appMessage).not.toMatch(/Gemini/);

    const quotaMessage = geminiQuotaMessage(5400);
    expect(quotaMessage).toMatch(/1h 30m/);
    expect(quotaMessage).toMatch(/১ ঘণ্টা ৩০ মিনিট/);
    expect(geminiQuotaMessage(null)).not.toMatch(/\d+h/);
  });
});

describe("chatRequestSchema", () => {
  it("accepts a valid conversation ending with the user", () => {
    const result = chatRequestSchema.safeParse({
      messages: [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi" },
        { role: "user", content: "How do I book?" },
      ],
    });

    expect(result.success).toBe(true);
  });

  it("rejects an empty conversation", () => {
    expect(chatRequestSchema.safeParse({ messages: [] }).success).toBe(false);
  });

  it("rejects a conversation that does not end with the user", () => {
    const result = chatRequestSchema.safeParse({
      messages: [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi" },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects messages over the per-message limit", () => {
    const result = chatRequestSchema.safeParse({
      messages: [
        { role: "user", content: "x".repeat(CHAT_MAX_MESSAGE_LENGTH + 1) },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("rejects too many messages", () => {
    const messages = Array.from({ length: CHAT_MAX_MESSAGES + 1 }, (_, index) => ({
      role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: "short",
    }));
    // Keep the last turn a user turn so only the count limit is exercised.
    messages[messages.length - 1] = { role: "user", content: "short" };

    expect(chatRequestSchema.safeParse({ messages }).success).toBe(false);
  });

  it("rejects a conversation over the total character limit", () => {
    const messages = Array.from({ length: CHAT_MAX_MESSAGES }, (_, index) => ({
      role: index === CHAT_MAX_MESSAGES - 1 ? ("user" as const) : ("assistant" as const),
      content: "x".repeat(700),
    }));

    expect(chatRequestSchema.safeParse({ messages }).success).toBe(false);
  });
});
