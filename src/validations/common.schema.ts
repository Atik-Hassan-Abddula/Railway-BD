import { z } from "zod";
import { isValidDateKey } from "@/utils/date-time";

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB ObjectId");

/** `YYYY-MM-DD` journey date (Asia/Dhaka calendar day). */
export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a date in YYYY-MM-DD format")
  .refine(isValidDateKey, "Invalid calendar date");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const searchSchema = z.object({
  search: z.string().trim().min(1).max(100).optional(),
});

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^(\+?880|0)1[3-9]\d{8}$/, "Invalid Bangladeshi phone number");
