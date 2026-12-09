import { z } from "zod";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

export const requestRefundSchema = z.object({
  bookingId: objectIdSchema,
  reason: z.string().trim().max(300).optional(),
});

export const processRefundSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "PROCESSED"]),
  notes: z.string().trim().max(500).optional(),
});

export const refundListQuerySchema = paginationSchema.extend({
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "PROCESSED", "FAILED"]).optional(),
});

export type RequestRefundInput = z.infer<typeof requestRefundSchema>;
export type ProcessRefundInput = z.infer<typeof processRefundSchema>;
export type RefundListQuery = z.infer<typeof refundListQuerySchema>;
