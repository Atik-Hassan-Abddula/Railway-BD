import { z } from "zod";
import { objectIdSchema, paginationSchema, searchSchema } from "@/validations/common.schema";

export const routeStopSchema = z.object({
  stationId: objectIdSchema,
  sequence: z.coerce.number().int().min(1),
  distanceKm: z.coerce.number().min(0),
  arrivalOffsetMinutes: z.coerce.number().int().min(0).optional(),
  departureOffsetMinutes: z.coerce.number().int().min(0).optional(),
  haltMinutes: z.coerce.number().int().min(0).optional(),
});

const stopsSchema = z
  .array(routeStopSchema)
  .min(2, "A route needs at least two stops")
  .refine(
    (stops) => new Set(stops.map((stop) => stop.sequence)).size === stops.length,
    "Stop sequences must be unique",
  )
  .refine(
    (stops) => new Set(stops.map((stop) => stop.stationId)).size === stops.length,
    "A station can only appear once per route",
  );

export const createRouteSchema = z.object({
  name: z.string().trim().min(2).max(150),
  code: z.string().trim().min(2).max(20).toUpperCase().optional(),
  stops: stopsSchema,
  totalDistanceKm: z.coerce.number().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateRouteSchema = createRouteSchema.partial().extend({ stops: stopsSchema.optional() });

export const routeListQuerySchema = paginationSchema.merge(searchSchema).extend({
  stationId: objectIdSchema.optional(),
});

export type RouteStopInput = z.infer<typeof routeStopSchema>;
export type CreateRouteInput = z.infer<typeof createRouteSchema>;
export type UpdateRouteInput = z.infer<typeof updateRouteSchema>;
export type RouteListQuery = z.infer<typeof routeListQuerySchema>;
