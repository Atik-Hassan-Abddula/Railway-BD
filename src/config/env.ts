import "server-only";

/**
 * Server-side environment access.
 *
 * Values are read lazily (never at module load) so `next build` can succeed
 * without secrets being present. Missing values throw only when the feature
 * that needs them is actually used.
 */

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing required environment variable "${name}". Add it to .env.local (see .env.example).`,
    );
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function getMongoUri(): string {
  return required("MONGODB_URI");
}

export function getBetterAuthSecret(): string {
  return required("BETTER_AUTH_SECRET");
}

export function getBetterAuthUrl(): string | undefined {
  return optional("BETTER_AUTH_URL");
}

/** Shared secret required by the internal expiry scheduler endpoint. */
export function getCronSecret(): string {
  return required("CRON_SECRET");
}

/** Public base URL of the app (used for redirects and payment callbacks). */
export function getAppBaseUrl(): string | undefined {
  const url = optional("APP_BASE_URL") ?? getBetterAuthUrl();
  return url?.replace(/\/$/, "");
}

export interface SslCommerzConfig {
  storeId: string;
  storePassword: string;
  isSandbox: boolean;
}

/**
 * Returns the SSLCommerz configuration, or `null` when it has not been
 * provided yet. Callers must treat `null` as "integration not configured"
 * instead of pretending a payment succeeded.
 */
export function getSslCommerzConfig(): SslCommerzConfig | null {
  const storeId = optional("SSLCOMMERZ_STORE_ID");
  const storePassword = optional("SSLCOMMERZ_STORE_PASSWORD");
  if (!storeId || !storePassword) return null;

  return {
    storeId,
    storePassword,
    isSandbox: optional("SSLCOMMERZ_IS_SANDBOX") !== "false",
  };
}

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
/** Model ids are path segments, so only allow safe characters. */
const GEMINI_MODEL_PATTERN = /^[A-Za-z0-9._-]+$/;

/**
 * Server-only Gemini configuration. Read lazily so builds and unrelated pages
 * do not require the assistant to be configured.
 */
export function getGeminiConfig(): GeminiConfig {
  const apiKey = required("GEMINI_API_KEY");
  const rawModel = optional("GEMINI_MODEL") ?? DEFAULT_GEMINI_MODEL;
  const model = rawModel.replace(/^models\//, "");

  if (!GEMINI_MODEL_PATTERN.test(model)) {
    throw new Error(
      'Invalid GEMINI_MODEL. Use a model id such as "gemini-3.8-flash".',
    );
  }

  return { apiKey, model };
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}
