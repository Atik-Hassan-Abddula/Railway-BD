import { z } from "zod";
import { BadRequestError } from "@/lib/api-error";
import { paymentCallbackSchema, type PaymentCallbackInput } from "@/validations/payment.schema";

export async function parseJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.infer<T>> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    throw new BadRequestError("Request body must be valid JSON");
  }
  return schema.parse(json);
}

export function parseQuery<T extends z.ZodType>(
  request: { nextUrl: { searchParams: URLSearchParams } },
  schema: T,
): z.infer<T> {
  return schema.parse(Object.fromEntries(request.nextUrl.searchParams));
}

/**
 * SSLCommerz sends callbacks as form data (POST) or query params (GET).
 * Values are normalized to strings before validation.
 */
export async function parsePaymentCallback(request: Request): Promise<PaymentCallbackInput> {
  const url = new URL(request.url);
  let raw: Record<string, unknown> = {};

  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") ?? "";
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const formData = await request.formData();
      raw = Object.fromEntries(
        [...formData.entries()].map(([key, value]) => [key, typeof value === "string" ? value : value.name]),
      );
    } else {
      try {
        raw = (await request.json()) as Record<string, unknown>;
      } catch {
        throw new BadRequestError("Unsupported payment callback body");
      }
    }
  } else {
    raw = Object.fromEntries(url.searchParams);
  }

  return paymentCallbackSchema.parse(raw);
}
