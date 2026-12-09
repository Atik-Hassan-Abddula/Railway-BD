import { Types } from "mongoose";
import { NotFoundError, ValidationError } from "@/lib/api-error";
import { routeRepository } from "@/repositories/route.repository";
import { stationRepository } from "@/repositories/station.repository";
import type { Route } from "@/models/route.model";
import type { CreateRouteInput, RouteListQuery, UpdateRouteInput } from "@/validations/route.schema";

function sortStops<T extends { sequence: number }>(stops: T[]): T[] {
  return [...stops].sort((a, b) => a.sequence - b.sequence);
}

function lastStopDistance(stops: { distanceKm: number }[]): number {
  return stops.reduce((max, stop) => Math.max(max, stop.distanceKm), 0);
}

async function assertStationsExist(stationIds: string[]): Promise<void> {
  const uniqueIds = [...new Set(stationIds)];
  const stations = await stationRepository.findByIds(uniqueIds);
  if (stations.length !== uniqueIds.length) {
    throw new ValidationError("One or more stations in the route do not exist");
  }
}

export const routeService = {
  async list(query: RouteListQuery) {
    return routeRepository.list(query);
  },

  async getById(id: string) {
    const route = await routeRepository.findById(id);
    if (!route) throw new NotFoundError("Route");
    return route;
  },

  async create(input: CreateRouteInput) {
    await assertStationsExist(input.stops.map((stop) => stop.stationId));
    const stops = sortStops(input.stops);

    return routeRepository.create({
      ...input,
      stops: stops.map((stop) => ({
        ...stop,
        stationId: new Types.ObjectId(stop.stationId),
      })) as unknown as Route["stops"],
      totalDistanceKm: input.totalDistanceKm ?? lastStopDistance(stops),
    });
  },

  async update(id: string, input: UpdateRouteInput) {
    const route = await routeRepository.findById(id);
    if (!route) throw new NotFoundError("Route");

    const { stops: stopsInput, ...rest } = input;
    let stops = stopsInput;
    if (stops) {
      await assertStationsExist(stops.map((stop) => stop.stationId));
      stops = sortStops(stops);
    }

    return routeRepository.updateById(id, {
      ...rest,
      ...(stops
        ? {
            stops: stops.map((stop) => ({
              ...stop,
              stationId: new Types.ObjectId(stop.stationId),
            })) as unknown as Route["stops"],
          }
        : {}),
      ...(input.totalDistanceKm === undefined && stops
        ? { totalDistanceKm: lastStopDistance(stops) }
        : {}),
    });
  },

  async remove(id: string) {
    const route = await routeRepository.findById(id);
    if (!route) throw new NotFoundError("Route");
    // TODO: block deletion when schedules reference it.
    return routeRepository.deleteById(id);
  },
};
