import { z } from "zod";
import { paginationSchema } from "@/validations/common.schema";

export const fareRuleFieldsSchema = z.object({
  name: z.string().trim().min(2).max(150),
  trainType: z.string().trim().max(50).optional(),
  coachType: z.string().trim().max(50).optional(),
  baseRatePerKm: z.coerce.number().min(0).max(100_000),
  minimumFare: z.coerce.number().min(0).max(1_000_000).optional(),
  reservationCharge: z.coerce.number().min(0).max(1_000_000).optional(),
  vatPercent: z.coerce.number().min(0).max(100).optional(),
  effectiveFrom: z.coerce.date(),
  effectiveTo: z.coerce.date().optional(),
  isActive: z.boolean().optional(),
});

export const createFareRuleSchema = fareRuleFieldsSchema.refine(
  (data) => !data.effectiveTo || data.effectiveTo.getTime() > data.effectiveFrom.getTime(),
  { message: "effectiveTo must be after effectiveFrom", path: ["effectiveTo"] },
);

export const updateFareRuleSchema = fareRuleFieldsSchema.partial();

export const fareRuleListQuerySchema = paginationSchema.extend({
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  trainType: z.string().trim().max(50).optional(),
  coachType: z.string().trim().max(50).optional(),
});

export type CreateFareRuleInput = z.infer<typeof createFareRuleSchema>;
export type UpdateFareRuleInput = z.infer<typeof updateFareRuleSchema>;
export type FareRuleListQuery = z.infer<typeof fareRuleListQuerySchema>;
