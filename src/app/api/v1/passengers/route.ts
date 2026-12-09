import type { NextRequest } from "next/server";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser } from "@/lib/session";
import { passengerService } from "@/services/passenger.service";
import { objectIdSchema } from "@/validations/common.schema";
import {
  createPassengerSchema,
  passengerListQuerySchema,
  updatePassengerSchema,
} from "@/validations/passenger.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = request.nextUrl.searchParams.get("id");

  if (id) {
    return apiSuccess(await passengerService.getById(user.id, objectIdSchema.parse(id)));
  }

  const query = parseQuery(request, passengerListQuerySchema);
  const result = await passengerService.list(user.id, query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const input = await parseJsonBody(request, createPassengerSchema);
  return apiCreated(await passengerService.create(user.id, input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, updatePassengerSchema);
  return apiSuccess(await passengerService.update(user.id, id, input));
});

export const DELETE = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await passengerService.remove(user.id, id));
});
