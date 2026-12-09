import { z } from "zod";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

const scheduleBaseSchema = z.object({
  trainId: objectIdSchema,
  routeId: objectIdSchema,
  departureAt: z.coerce.date(),
  arrivalAt: z.coerce.date(),
  status: z.enum(["SCHEDULED", "DELAYED", "CANCELLED", "COMPLETED"]).optional(),
  fareMultiplier: z.coerce.number().min(0.1).max(10).optional(),
  isActive: z.boolean().optional(),
});

function withTimeOrder<T extends { departureAt?: Date; arrivalAt?: Date }>(schema: z.ZodType<T>) {
  return schema.refine(
    (data) =>
      !data.departureAt || !data.arrivalAt || data.arrivalAt.getTime() > data.departureAt.getTime(),
    { message: "arrivalAt must be after departureAt", path: ["arrivalAt"] },
  );
}

export const createScheduleSchema = withTimeOrder(scheduleBaseSchema);

export const updateScheduleSchema = withTimeOrder(scheduleBaseSchema.partial());

export const scheduleListQuerySchema = paginationSchema.extend({
  trainId: objectIdSchema.optional(),
  routeId: objectIdSchema.optional(),
  status: z.enum(["SCHEDULED", "DELAYED", "CANCELLED", "COMPLETED"]).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;
export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>;
export type ScheduleListQuery = z.infer<typeof scheduleListQuerySchema>;
