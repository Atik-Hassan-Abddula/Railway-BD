import { z } from "zod";
import {
  dateKeySchema,
  objectIdSchema,
  paginationSchema,
  searchSchema,
} from "@/validations/common.schema";

export const publicStationListQuerySchema = paginationSchema.merge(searchSchema);

export const publicScheduleSearchQuerySchema = paginationSchema.extend({
  fromStationId: objectIdSchema,
  toStationId: objectIdSchema,
  date: dateKeySchema,
});

export type PublicStationListQuery = z.infer<typeof publicStationListQuerySchema>;
export type PublicScheduleSearchQuery = z.infer<typeof publicScheduleSearchQuerySchema>;
