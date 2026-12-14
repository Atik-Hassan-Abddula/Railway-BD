import { z } from "zod";
import { parseDateKey } from "@/utils/date-time";
import { dateKeySchema, objectIdSchema } from "@/validations/common.schema";

/** Bounded windows keep admin/dashboard aggregation requests predictable. */
export const ANALYTICS_MAX_RANGE_DAYS = 366;
export const ANALYTICS_DEFAULT_TOP_N = 10;
export const ANALYTICS_MAX_TOP_N = 100;
export const ANALYTICS_DEFAULT_HISTORY_LIMIT = 20;
export const ANALYTICS_MAX_HISTORY_LIMIT = 100;

const DAY_MS = 86_400_000;

function inclusiveDayCount(from: string, to: string): number {
  return (
    Math.floor((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / DAY_MS) + 1
  );
}

function isOrderedRange(from?: string, to?: string): boolean {
  if (!from || !to) return true;
  return parseDateKey(from).getTime() <= parseDateKey(to).getTime();
}

function isBoundedRange(from?: string, to?: string): boolean {
  if (!from || !to) return true;
  return inclusiveDayCount(from, to) <= ANALYTICS_MAX_RANGE_DAYS;
}

function hasBothOrNeither(from?: string, to?: string): boolean {
  return Boolean(from) === Boolean(to);
}

const dateRangeShape = {
  from: dateKeySchema.optional(),
  to: dateKeySchema.optional(),
};

/**
 * Admin filters. Unknown query parameters are stripped by Zod, and the
 * server-derived `asOf` clock is never accepted from the client.
 */
export const adminAnalyticsQuerySchema = z
  .object({
    ...dateRangeShape,
    trainId: objectIdSchema.optional(),
    routeId: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(ANALYTICS_MAX_TOP_N).optional(),
  })
  .refine((query) => hasBothOrNeither(query.from, query.to), {
    message: "Provide both from and to date filters",
    path: ["to"],
  })
  .refine((query) => isOrderedRange(query.from, query.to), {
    message: "from must be on or before to",
    path: ["to"],
  })
  .refine((query) => isBoundedRange(query.from, query.to), {
    message: `Date range cannot exceed ${ANALYTICS_MAX_RANGE_DAYS} days`,
    path: ["to"],
  });

/**
 * Passenger filters. Ownership is never part of this schema; the route derives
 * the user id from the authenticated session only.
 */
export const passengerAnalyticsQuerySchema = z
  .object({
    ...dateRangeShape,
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(ANALYTICS_MAX_HISTORY_LIMIT)
      .optional(),
  })
  .refine((query) => hasBothOrNeither(query.from, query.to), {
    message: "Provide both from and to date filters",
    path: ["to"],
  })
  .refine((query) => isOrderedRange(query.from, query.to), {
    message: "from must be on or before to",
    path: ["to"],
  })
  .refine((query) => isBoundedRange(query.from, query.to), {
    message: `Date range cannot exceed ${ANALYTICS_MAX_RANGE_DAYS} days`,
    path: ["to"],
  });

export type AdminAnalyticsQuery = z.infer<typeof adminAnalyticsQuerySchema>;
export type PassengerAnalyticsQuery = z.infer<typeof passengerAnalyticsQuerySchema>;
