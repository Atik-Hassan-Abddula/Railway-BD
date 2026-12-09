import { z } from "zod";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

export const COACH_TYPES = [
  "AC_CHAIR",
  "AC_SLEEPER",
  "NON_AC_CHAIR",
  "SLEEPER",
  "FIRST_CLASS",
  "OTHER",
] as const;

export const createCoachSchema = z.object({
  trainId: objectIdSchema,
  code: z.string().trim().min(1).max(20).toUpperCase(),
  coachType: z.enum(COACH_TYPES).optional(),
  capacity: z.coerce.number().int().min(1).max(500),
  order: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateCoachSchema = createCoachSchema.partial();

export const coachListQuerySchema = paginationSchema.extend({
  trainId: objectIdSchema.optional(),
});

export type CreateCoachInput = z.infer<typeof createCoachSchema>;
export type UpdateCoachInput = z.infer<typeof updateCoachSchema>;
export type CoachListQuery = z.infer<typeof coachListQuerySchema>;
