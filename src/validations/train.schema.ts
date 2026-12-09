import { z } from "zod";
import { TRAIN_STATUS_VALUES, TRAIN_TYPE_VALUES } from "@/constants/train-status";
import { paginationSchema, searchSchema } from "@/validations/common.schema";

export const createTrainSchema = z.object({
  code: z.string().trim().min(2).max(20).toUpperCase(),
  name: z.string().trim().min(2).max(150),
  trainType: z.enum(TRAIN_TYPE_VALUES as [string, ...string[]]).optional(),
  status: z.enum(TRAIN_STATUS_VALUES as [string, ...string[]]).optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(500).optional(),
});

export const updateTrainSchema = createTrainSchema.partial();

export const trainListQuerySchema = paginationSchema
  .merge(searchSchema)
  .extend({
    status: z.enum(TRAIN_STATUS_VALUES as [string, ...string[]]).optional(),
    trainType: z.enum(TRAIN_TYPE_VALUES as [string, ...string[]]).optional(),
  });

export type CreateTrainInput = z.infer<typeof createTrainSchema>;
export type UpdateTrainInput = z.infer<typeof updateTrainSchema>;
export type TrainListQuery = z.infer<typeof trainListQuerySchema>;
