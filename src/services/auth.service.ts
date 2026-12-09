import "server-only";
import { getAuth } from "@/lib/auth";
import { userRepository } from "@/repositories/user.repository";
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "@/validations/auth.schema";

/**
 * Server-side auth operations built on Better Auth's own API.
 * Client components should use auth-client.ts instead.
 */
export const authService = {
  async register(input: RegisterInput) {
    const auth = await getAuth();
    const result = await auth.api.signUpEmail({
      body: { name: input.name, email: input.email, password: input.password },
    });

    if (result?.user?.id) {
      await userRepository.upsertByAuthUserId(result.user.id, {});
    }
    return result;
  },

  async login(input: LoginInput) {
    const auth = await getAuth();
    return auth.api.signInEmail({
      body: { email: input.email, password: input.password },
    });
  },

  async logout(headers: Headers) {
    const auth = await getAuth();
    return auth.api.signOut({ headers });
  },

  async getSession(headers: Headers) {
    const auth = await getAuth();
    return auth.api.getSession({ headers });
  },

  async requestPasswordReset(email: string, redirectTo?: string) {
    const auth = await getAuth();
    return auth.api.requestPasswordReset({
      body: { email, ...(redirectTo ? { redirectTo } : {}) },
    });
  },

  async resetPassword(input: ResetPasswordInput) {
    const auth = await getAuth();
    return auth.api.resetPassword({
      body: { newPassword: input.password, token: input.token },
    });
  },

  async changePassword(headers: Headers, input: ChangePasswordInput) {
    const auth = await getAuth();
    return auth.api.changePassword({
      headers,
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: true,
      },
    });
  },

  async sendVerificationEmail(email: string, callbackURL?: string) {
    const auth = await getAuth();
    return auth.api.sendVerificationEmail({
      body: { email, ...(callbackURL ? { callbackURL } : {}) },
    });
  },
};
