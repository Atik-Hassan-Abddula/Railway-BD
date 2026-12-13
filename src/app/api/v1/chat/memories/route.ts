import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody } from "@/lib/request";
import { requireAuthenticatedUser } from "@/lib/session";
import { chatMemoryService } from "@/services/chat-memory.service";
import { objectIdSchema } from "@/validations/common.schema";
import { chatMemorySettingsSchema } from "@/validations/chat.schema";

/** View and manage only the signed-in user's long-term memories. */
export const GET = withApiHandler(async () => {
  const user = await requireAuthenticatedUser();
  return apiSuccess(await chatMemoryService.list(user.id));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const input = await parseJsonBody(request, chatMemorySettingsSchema);
  return apiSuccess(await chatMemoryService.setEnabled(user.id, input.enabled));
});

export const DELETE = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();

  if (request.nextUrl.searchParams.get("all") === "true") {
    return apiSuccess(await chatMemoryService.clear(user.id));
  }

  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await chatMemoryService.deleteOne(user.id, id));
});
