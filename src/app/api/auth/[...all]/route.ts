import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

/**
 * Better Auth catch-all handler (`/api/auth/*`).
 * The auth instance is created lazily on the first request.
 */
const handlers = toNextJsHandler(async (request) => {
  const auth = await getAuth();
  return auth.handler(request);
});

export const { GET, POST, PATCH, PUT, DELETE } = handlers;
