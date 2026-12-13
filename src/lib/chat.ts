/**
 * Shared chat contract used by the widget, the validation schema and the
 * Gemini service. Kept free of server-only imports so the client can reuse the
 * limits and types without pulling in environment access.
 */

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface GeminiContent {
  role: "user" | "model";
  parts: Array<{ text: string }>;
}

/** Maximum number of messages accepted in a single API request. */
export const CHAT_MAX_MESSAGES = 20;
/** Maximum characters in one message. */
export const CHAT_MAX_MESSAGE_LENGTH = 2000;
/** Maximum characters across the whole conversation sent to Gemini. */
export const CHAT_MAX_TOTAL_LENGTH = 12_000;
/** How much history the widget sends with each request. */
export const CHAT_CLIENT_HISTORY_MESSAGES = 12;
/** Reject oversized request bodies before parsing them. */
export const CHAT_REQUEST_MAX_BYTES = 64 * 1024;

/** Shared user-facing warning for personal data that must never reach Gemini. */
export const SENSITIVE_CHAT_DATA_MESSAGE =
  "Please remove personal details (names, phone numbers, email addresses, booking IDs, passwords or tokens) before sending. RailWay BD does not need them in chat.";

/**
 * Conservative patterns for data that must not leave the app. This is a
 * safety net, not a substitute for the system instruction: the assistant is
 * never given passenger, payment or authentication records in the first place.
 */
const SENSITIVE_CHAT_PATTERNS: readonly RegExp[] = [
  // Email addresses
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  // Bangladeshi phone numbers, with or without +880 and separators
  /(?:\+?880[\s-]?|0)1[3-9][\d\s-]{7,11}\d\b/,
  // Explicit international numbers
  /\+\d{1,3}[\s-]?\d{6,14}\b/,
  // Long unlabeled identifiers (card/NID/account range)
  /\b\d{13,19}\b/,
  // Labelled identifiers, which can be shorter
  /\b(?:nid|national\s+id|passport|account|card|mobile|phone|student\s+id|registration)\s*(?:number|no\.?)?\s*[:#-]?\s*\d{6,}\b/i,
  // Grouped 16-digit card numbers
  /\b(?:\d{4}[ -]){3}\d{4}\b/,
  // Authentication tokens
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/i,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
  /\b(?:AIza|sk-|ghp_|xox[baprs]-)[A-Za-z0-9_-]{8,}\b/,
  // Internal/booking identifiers
  /\b[0-9a-f]{24}\b/i,
  /\bRB-\d{8}-[A-Z2-9]{5}\b/i,
  // Clearly labelled secrets or identity data
  /\b(?:password|passwd|otp|pin|cvv)\s*[:=]\s*\S+/i,
  /\b(?:passenger|full|holder)\s+name\s*[:\-]\s*\S+/i,
  /\bmy\s+name\s+is\s+\S+/i,
  /\b(?:nid|national\s+id|passport(?:\s+number)?|date\s+of\s+birth|dob)\s*[:\-]\s*[A-Z0-9-]{4,}\b/i,
];

/** True when the text appears to contain personal, payment or secret data. */
export function containsSensitiveChatData(value: string): boolean {
  return SENSITIVE_CHAT_PATTERNS.some((pattern) => pattern.test(value));
}

/**
 * Keeps the most recent messages. The server validates the same limits, so the
 * client can never widen them.
 */
export function trimChatHistory(
  messages: ChatMessage[],
  limit = CHAT_CLIENT_HISTORY_MESSAGES,
): ChatMessage[] {
  return messages.slice(-limit);
}

/**
 * Converts the app's chat roles into Gemini `contents`:
 * - `assistant` becomes `model`;
 * - consecutive messages with the same role are merged;
 * - leading model messages are dropped so the conversation starts with a user
 *   turn, which the Gemini API expects.
 */
export function toGeminiContents(messages: ChatMessage[]): GeminiContent[] {
  const contents: GeminiContent[] = [];

  for (const message of messages) {
    const text = message.content.trim();
    if (!text) continue;

    const role = message.role === "assistant" ? "model" : "user";
    const previous = contents[contents.length - 1];

    if (previous?.role === role) {
      previous.parts[0].text += `\n\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  while (contents.length > 0 && contents[0].role === "model") {
    contents.shift();
  }

  return contents;
}
