"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Browser auth client. It talks to `/api/auth/*` on the current origin, so no
 * secret or absolute URL is needed here.
 */
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
