import "server-only";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError } from "better-auth/api";
import { getAppBaseUrl, getBetterAuthSecret, getBetterAuthUrl } from "@/config/env";
import { DEFAULT_ROLE } from "@/config/roles.config";
import { logger } from "@/lib/logger";
import { getMongoClient, getMongoDb } from "@/lib/mongodb";
import { userRepository } from "@/repositories/user.repository";

/**
 * Better Auth owns authentication data (user credentials, sessions,
 * accounts, verification tokens) in its own MongoDB collections.
 * Application profile data lives in `user_profiles` (see user.model.ts).
 *
 * The instance is created lazily so `next build` does not require
 * MONGODB_URI / BETTER_AUTH_SECRET to be present.
 */
async function createAuth() {
  const [db, client] = await Promise.all([getMongoDb(), getMongoClient()]);
  const baseURL = getBetterAuthUrl() ?? getAppBaseUrl();

  return betterAuth({
    database: mongodbAdapter(db, {
      client,
      // Standalone MongoDB deployments do not support transactions.
      transaction: false,
    }),
    secret: getBetterAuthSecret(),
    ...(baseURL ? { baseURL, trustedOrigins: [baseURL] } : {}),
    emailAndPassword: {
      enabled: true,
      // TODO: switch to `true` once email delivery is configured.
      requireEmailVerification: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      sendResetPassword: async ({ user, url }) => {
        // TODO: send this through an email provider. The URL contains a
        // one-time token, so it is only printed in development.
        if (process.env.NODE_ENV === "development") {
          console.warn(`[auth] Password reset email not configured. Link for ${user.email}: ${url}`);
        } else {
          console.warn(`[auth] Password reset requested for ${user.email}, but no email provider is configured.`);
        }
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        // TODO: send this through an email provider.
        if (process.env.NODE_ENV === "development") {
          console.warn(`[auth] Verification email not configured. Link for ${user.email}: ${url}`);
        } else {
          console.warn(`[auth] Verification requested for ${user.email}, but no email provider is configured.`);
        }
      },
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: DEFAULT_ROLE,
          // `input: false` prevents clients from sending a role on
          // sign-up or profile update. Only server-side code may set it.
          input: false,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, role: DEFAULT_ROLE },
          }),
          after: async (user) => {
            try {
              // Idempotent upsert - never overwrites an existing profile.
              await userRepository.createProfileIfMissing(user.id);
            } catch (error) {
              // Do not fail signup after the auth user was created; the
              // profile is recovered lazily on the next authenticated call.
              logger.error("Failed to create application profile after signup", error, {
                authUserId: user.id,
              });
            }
          },
        },
        update: {
          before: async (user) => {
            // Defense in depth: `input: false` already hides the field from
            // clients. Role changes must never happen through the auth API.
            if ("role" in user && user.role !== undefined) {
              throw new APIError("BAD_REQUEST", {
                message: "Role changes are not allowed through the authentication API",
              });
            }
          },
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh once per day
    },
  });
}

type AuthInstance = Awaited<ReturnType<typeof createAuth>>;

let authPromise: Promise<AuthInstance> | null = null;

export async function getAuth(): Promise<AuthInstance> {
  if (!authPromise) {
    authPromise = createAuth().catch((error: unknown) => {
      authPromise = null;
      throw error;
    });
  }
  return authPromise;
}
