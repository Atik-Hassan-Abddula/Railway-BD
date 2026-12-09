import { z } from "zod";
import { PAYMENT_STATUS_VALUES } from "@/constants/payment-status";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

export const initiatePaymentSchema = z.object({
  bookingId: objectIdSchema,
});

/** Fields SSLCommerz sends back on success/fail/cancel and IPN. */
export const paymentCallbackSchema = z.object({
  tran_id: z.string().trim().min(1),
  val_id: z.string().trim().optional(),
  amount: z.string().trim().optional(),
  card_type: z.string().trim().optional(),
  bank_tran_id: z.string().trim().optional(),
  status: z.string().trim().optional(),
  error: z.string().trim().optional(),
});

export const paymentListQuerySchema = paginationSchema.extend({
  status: z.enum(PAYMENT_STATUS_VALUES as [string, ...string[]]).optional(),
  bookingId: objectIdSchema.optional(),
});

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type PaymentCallbackInput = z.infer<typeof paymentCallbackSchema>;
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
