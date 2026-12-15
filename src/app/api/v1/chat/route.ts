import type { NextRequest } from "next/server";
import { ApiError } from "@/lib/api-error";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import {
  CHAT_ERROR_CODES,
  CHAT_REQUEST_MAX_BYTES,
  chatRateLimitMessage,
} from "@/lib/chat";
import { createRateLimiter } from "@/lib/rate-limit";
import { parseJsonBody } from "@/lib/request";
import { getCurrentUser } from "@/lib/session";
import { chatService } from "@/services/chat.service";
import { chatRequestSchema } from "@/validations/chat.schema";

/** Best-effort per-process flood protection; provider quota may still apply. */
const chatRateLimit = createRateLimiter({ limit: 12, windowMs: 60_000 });

function clientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "anonymous"
  );
}

/**
 * Public RailWay BD assistant endpoint.
 *
 * It exposes no database access and no tools: the only side effect is a
 * server-side call to the configured chat provider with the validated conversation.
 */
export const POST = withApiHandler(async (request: NextRequest) => {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > CHAT_REQUEST_MAX_BYTES) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Chat request is too large");
  }

  const rate = chatRateLimit(clientKey(request));
  if (!rate.allowed) {
    throw new ApiError(
      429,
      CHAT_ERROR_CODES.APP_RATE_LIMITED,
      chatRateLimitMessage(rate.retryAfterSeconds),
      { retryAfterSeconds: rate.retryAfterSeconds },
    );
  }

  const input = await parseJsonBody(request, chatRequestSchema);
  const user = await getCurrentUser();
  const result = await chatService.reply(user?.id ?? null, input);

  return apiSuccess(result);
});
