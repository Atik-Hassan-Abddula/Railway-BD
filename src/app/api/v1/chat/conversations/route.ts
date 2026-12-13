import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { requireAuthenticatedUser } from "@/lib/session";
import { chatConversationService } from "@/services/chat-conversation.service";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

/** Own conversations only: the server session supplies the user id. */
export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = request.nextUrl.searchParams.get("id");

  if (id) {
    return apiSuccess(
      await chatConversationService.get(user.id, objectIdSchema.parse(id)),
    );
  }

  const query = parseQuery(request, paginationSchema);
  const result = await chatConversationService.list(user.id, query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const DELETE = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await chatConversationService.remove(user.id, id));
});
