/**
 * Shared chat contract used by the widget, the validation schema and the
 * chat provider service. Kept free of server-only imports so the client can
 * reuse the limits and types without pulling in environment access.
 */

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatCompletionMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Maximum number of messages accepted in a single API request. */
export const CHAT_MAX_MESSAGES = 20;
/** Maximum characters in one message. */
export const CHAT_MAX_MESSAGE_LENGTH = 2000;
/** Maximum characters across the whole conversation sent to the chat provider. */
export const CHAT_MAX_TOTAL_LENGTH = 12_000;
/** How much history the widget sends with each request. */
export const CHAT_CLIENT_HISTORY_MESSAGES = 12;
/** Reject oversized request bodies before parsing them. */
export const CHAT_REQUEST_MAX_BYTES = 64 * 1024;

/** Shared user-facing warning for personal data that must never reach the provider. */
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

/** Machine-readable chat error codes shared by the route, service and widget. */
export const CHAT_ERROR_CODES = {
  APP_RATE_LIMITED: "CHAT_RATE_LIMITED",
  PROVIDER_QUOTA_EXHAUSTED: "CHAT_PROVIDER_QUOTA_EXHAUSTED",
} as const;

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => BANGLA_DIGITS[Number(digit)]);
}

function normalizeDelaySeconds(seconds?: number | null): number | null {
  if (seconds === undefined || seconds === null) return null;
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.max(1, Math.round(seconds));
}

/** English retry duration, or null when no real delay is known. */
export function formatRetryDelay(seconds?: number | null): string | null {
  const total = normalizeDelaySeconds(seconds);
  if (total === null) return null;

  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${remainingSeconds}s`;
}

/** Bangla retry duration, or null when no real delay is known. */
export function formatRetryDelayBangla(seconds?: number | null): string | null {
  const total = normalizeDelaySeconds(seconds);
  if (total === null) return null;

  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${toBanglaDigits(days)} দিন`);
  if (hours > 0) parts.push(`${toBanglaDigits(hours)} ঘণ্টা`);
  if (minutes > 0) parts.push(`${toBanglaDigits(minutes)} মিনিট`);
  if (parts.length === 0) parts.push(`${toBanglaDigits(remainingSeconds)} সেকেন্ড`);

  return parts.join(" ");
}

/** Provider quota/rate-limit message. A time is shown only when upstream supplied one. */
export function providerQuotaMessage(seconds?: number | null): string {
  const english = formatRetryDelay(seconds);
  const bangla = formatRetryDelayBangla(seconds);

  if (english && bangla) {
    return `The AI assistant is temporarily rate-limited. Please try again in ${english}. / AI সহকারী সাময়িকভাবে রেট-লিমিটেড। ${bangla} পরে আবার চেষ্টা করুন।`;
  }

  return "The AI assistant is temporarily rate-limited. Please try again later. / AI সহকারী সাময়িকভাবে রেট-লিমিটেড। কিছুক্ষণ পর আবার চেষ্টা করুন।";
}

/** Application-level message flood message, separate from provider quota. */
export function chatRateLimitMessage(seconds: number): string {
  const delay = normalizeDelaySeconds(seconds) ?? 1;
  return `Too many chat messages. Please try again in ${formatRetryDelay(delay)}. / অনেকগুলো বার্তা পাঠানো হয়েছে। ${formatRetryDelayBangla(delay)} পরে আবার চেষ্টা করুন।`;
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
 * Converts app chat messages into OpenAI-compatible chat messages:
 * - consecutive same-role messages are merged;
 * - leading assistant messages are dropped so the conversation starts with a user turn.
 */
export function toChatCompletionMessages(
  messages: ChatMessage[],
): Array<{ role: "user" | "assistant"; content: string }> {
  const result: Array<{ role: "user" | "assistant"; content: string }> = [];

  for (const message of messages) {
    const content = message.content.trim();
    if (!content) continue;

    const role = message.role === "assistant" ? "assistant" : "user";
    const previous = result[result.length - 1];

    if (previous?.role === role) {
      previous.content += `\n\n${content}`;
    } else {
      result.push({ role, content });
    }
  }

  while (result.length > 0 && result[0].role === "assistant") {
    result.shift();
  }

  return result;
}
