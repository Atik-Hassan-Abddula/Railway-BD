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

/**
 * All-trains board. Stations are optional, but they must be supplied together
 * so a fare/origin-destination projection is always unambiguous.
 */
export const publicTrainBoardQuerySchema = paginationSchema
  .extend({
    date: dateKeySchema,
    fromStationId: objectIdSchema.optional(),
    toStationId: objectIdSchema.optional(),
    search: z.string().trim().max(100).optional(),
    /** Extends the board beyond the selected day (used by fallback lists). */
    upcoming: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
  })
  .refine(
    (data) =>
      (!data.fromStationId && !data.toStationId) ||
      Boolean(data.fromStationId && data.toStationId),
    { message: "Provide both stations or neither", path: ["toStationId"] },
  )
  .refine(
    (data) => !data.fromStationId || data.fromStationId !== data.toStationId,
    { message: "From and To stations must differ", path: ["toStationId"] },
  );

export const publicSeatMapQuerySchema = z.object({
  /** Defaults to the schedule's own departure date. */
  journeyDate: dateKeySchema.optional(),
  fromStationId: objectIdSchema.optional(),
  toStationId: objectIdSchema.optional(),
});

export type PublicStationListQuery = z.infer<typeof publicStationListQuerySchema>;
export type PublicScheduleSearchQuery = z.infer<typeof publicScheduleSearchQuerySchema>;
export type PublicTrainBoardQuery = z.infer<typeof publicTrainBoardQuerySchema>;
export type PublicSeatMapQuery = z.infer<typeof publicSeatMapQuerySchema>;
