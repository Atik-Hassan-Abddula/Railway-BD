import { Types } from "mongoose";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/api-error";
import { assertStationScope, type CurrentUser } from "@/lib/session";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { bookingRepository } from "@/repositories/booking.repository";
import { journeyInventoryRepository } from "@/repositories/journey-inventory.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { trainRepository } from "@/repositories/train.repository";
import type {
  CreateScheduleInput,
  ScheduleListQuery,
  UpdateScheduleInput,
} from "@/validations/schedule.schema";

export const scheduleService = {
  async list(query: ScheduleListQuery, scopeIds: string[] | null = null) {
    if (!scopeIds) return scheduleRepository.list(query);

    const routeIds = await routeRepository.findIdsByStationIds(scopeIds);
    if (routeIds.length === 0 || (query.routeId && !routeIds.includes(query.routeId))) {
      return emptyPaginatedResult(query.page, query.limit);
    }

    return scheduleRepository.list({
      ...query,
      routeIds: query.routeId ? [query.routeId] : routeIds,
    });
  },

  async getById(id: string) {
    const schedule = await scheduleRepository.findById(id);
    if (!schedule) throw new NotFoundError("Schedule");
    return schedule;
  },

  async create(user: CurrentUser, input: CreateScheduleInput) {
    const [train, route] = await Promise.all([
      trainRepository.findById(input.trainId),
      routeRepository.findById(input.routeId),
    ]);
    if (!train) throw new ValidationError("Train does not exist");
    if (!route) throw new ValidationError("Route does not exist");

    // Station managers may only create schedules for routes that serve one
    // of their assigned stations. Admins/super admins bypass this check.
    await assertStationScope(
      user,
      route.stops.map((stop) => String(stop.stationId)),
    );

    return scheduleRepository.create({
      ...input,
      trainId: new Types.ObjectId(input.trainId),
      routeId: new Types.ObjectId(input.routeId),
    });
  },

  async update(user: CurrentUser, id: string, input: UpdateScheduleInput) {
    const schedule = await scheduleRepository.findById(id);
    if (!schedule) throw new NotFoundError("Schedule");

    // Station-scoped staff may only touch schedules on routes serving their
    // assigned stations - checked against the persisted current route.
    const currentRoute = await routeRepository.findById(String(schedule.routeId));
    if (!currentRoute) {
      // Fail closed: station scope cannot be verified without the route.
      throw new NotFoundError("Route");
    }
    await assertStationScope(
      user,
      currentRoute.stops.map((stop) => String(stop.stationId)),
    );

    if (input.trainId && !(await trainRepository.findById(input.trainId))) {
      throw new ValidationError("Train does not exist");
    }
    if (input.routeId) {
      const nextRoute = await routeRepository.findById(input.routeId);
      if (!nextRoute) throw new ValidationError("Route does not exist");
      if (input.routeId !== String(schedule.routeId)) {
        // Moving a schedule to another route also requires scope there.
        await assertStationScope(
          user,
          nextRoute.stops.map((stop) => String(stop.stationId)),
        );
      }
    }

    // Identity changes would invalidate existing bookings (stations, fare,
    // journey date) and inventory (keyed by schedule + journey date).
    const identityChanged =
      (input.trainId !== undefined && input.trainId !== String(schedule.trainId)) ||
      (input.routeId !== undefined && input.routeId !== String(schedule.routeId)) ||
      (input.departureAt !== undefined &&
        input.departureAt.getTime() !== schedule.departureAt.getTime());
    if (identityChanged) {
      const [bookings, inventory] = await Promise.all([
        bookingRepository.countByScheduleId(id),
        journeyInventoryRepository.countByScheduleId(id),
      ]);
      if (bookings > 0 || inventory > 0) {
        throw new ConflictError(
          "Schedule train, route or departure cannot change while bookings or journey inventory reference it",
        );
      }
    }

    const departureAt = input.departureAt ?? schedule.departureAt;
    const arrivalAt = input.arrivalAt ?? schedule.arrivalAt;
    if (arrivalAt.getTime() <= departureAt.getTime()) {
      throw new ValidationError("arrivalAt must be after departureAt");
    }

    const { trainId, routeId, ...rest } = input;
    return scheduleRepository.updateById(id, {
      ...rest,
      ...(trainId ? { trainId: new Types.ObjectId(trainId) } : {}),
      ...(routeId ? { routeId: new Types.ObjectId(routeId) } : {}),
    });
  },

  async remove(user: CurrentUser, id: string) {
    const schedule = await scheduleRepository.findById(id);
    if (!schedule) throw new NotFoundError("Schedule");

    const route = await routeRepository.findById(String(schedule.routeId));
    if (!route) {
      // Fail closed: station scope cannot be verified without the route.
      throw new NotFoundError("Route");
    }
    await assertStationScope(
      user,
      route.stops.map((stop) => String(stop.stationId)),
    );

    // Bookings (and their reservations/payments) and inventory are business
    // records; they are never cascade-deleted.
    const [bookings, inventory] = await Promise.all([
      bookingRepository.countByScheduleId(id),
      journeyInventoryRepository.countByScheduleId(id),
    ]);
    if (bookings > 0 || inventory > 0) {
      throw new ConflictError(
        "Schedule cannot be deleted while bookings or journey inventory reference it",
      );
    }

    return scheduleRepository.deleteById(id);
  },
};
