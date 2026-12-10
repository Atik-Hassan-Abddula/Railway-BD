import { Types } from "mongoose";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/api-error";
import { assertStationScope, type CurrentUser } from "@/lib/session";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { bookingRepository } from "@/repositories/booking.repository";
import { journeyInventoryRepository } from "@/repositories/journey-inventory.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { trainRepository } from "@/repositories/train.repository";
import { isExpired } from "@/utils/date-time";
import { routeDurationMinutes } from "@/utils/route-time";
import type {
  CreateScheduleInput,
  ScheduleListQuery,
  UpdateScheduleInput,
} from "@/validations/schedule.schema";

type RouteDocument = NonNullable<Awaited<ReturnType<typeof routeRepository.findById>>>;

function isTrainActive(train: { isActive?: boolean | null; status?: string | null }): boolean {
  return train.isActive !== false && train.status !== "INACTIVE";
}

function isRouteActive(route: { isActive?: boolean | null }): boolean {
  return route.isActive !== false;
}

/**
 * A schedule cannot be shorter than the route it operates. Route offsets are
 * minutes after route departure; routes without offsets are skipped because
 * there is no reliable duration to compare against.
 */
function assertRouteDuration(
  departureAt: Date,
  arrivalAt: Date,
  stops: readonly {
    arrivalOffsetMinutes?: number | null;
    departureOffsetMinutes?: number | null;
  }[],
): void {
  const routeMinutes = routeDurationMinutes(stops);
  if (routeMinutes === null) return;

  const scheduleMinutes = Math.floor(
    (arrivalAt.getTime() - departureAt.getTime()) / 60_000,
  );
  if (scheduleMinutes < routeMinutes) {
    throw new ValidationError(
      `Schedule duration (${scheduleMinutes} min) is shorter than the route duration (${routeMinutes} min)`,
    );
  }
}

/**
 * Best-effort overlap guard. This deployment uses standalone MongoDB, which
 * has no transactions or range-exclusion constraints, so two concurrent
 * writes can still pass this check (see scheduleRepository.findOverlapping).
 */
async function assertNoTrainOverlap(
  trainId: string,
  departureAt: Date,
  arrivalAt: Date,
  excludeId?: string,
): Promise<void> {
  const overlapping = await scheduleRepository.findOverlapping(
    trainId,
    departureAt,
    arrivalAt,
    excludeId,
  );
  if (overlapping) {
    throw new ConflictError("An overlapping schedule already exists for this train");
  }
}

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

    if (!isTrainActive(train)) throw new ValidationError("Train is inactive");
    if (!isRouteActive(route)) throw new ValidationError("Route is inactive");
    if (isExpired(input.departureAt)) {
      throw new ValidationError("Departure must be in the future");
    }

    assertRouteDuration(input.departureAt, input.arrivalAt, route.stops);
    await assertNoTrainOverlap(input.trainId, input.departureAt, input.arrivalAt);

    return scheduleRepository.create({
      ...input,
      trainId: new Types.ObjectId(input.trainId),
      routeId: new Types.ObjectId(input.routeId),
    });
  },

  async update(user: CurrentUser, id: string, input: UpdateScheduleInput) {
    const schedule = await scheduleRepository.findById(id);
    if (!schedule) throw new NotFoundError("Schedule");

    const departureAt = input.departureAt ?? schedule.departureAt;
    const arrivalAt = input.arrivalAt ?? schedule.arrivalAt;
    const trainIdChanged =
      input.trainId !== undefined && input.trainId !== String(schedule.trainId);
    const routeIdChanged =
      input.routeId !== undefined && input.routeId !== String(schedule.routeId);
    const departureChanged =
      input.departureAt !== undefined &&
      input.departureAt.getTime() !== schedule.departureAt.getTime();
    const arrivalChanged =
      input.arrivalAt !== undefined &&
      input.arrivalAt.getTime() !== schedule.arrivalAt.getTime();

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

    if (input.trainId) {
      const nextTrain = await trainRepository.findById(input.trainId);
      if (!nextTrain) throw new ValidationError("Train does not exist");
      if (trainIdChanged && !isTrainActive(nextTrain)) {
        throw new ValidationError("Train is inactive");
      }
    }

    let targetRoute: RouteDocument | null = null;
    if (input.routeId) {
      targetRoute = await routeRepository.findById(input.routeId);
      if (!targetRoute) throw new ValidationError("Route does not exist");
      if (routeIdChanged) {
        // Moving a schedule to another route also requires scope there.
        await assertStationScope(
          user,
          targetRoute.stops.map((stop) => String(stop.stationId)),
        );
        if (!isRouteActive(targetRoute)) throw new ValidationError("Route is inactive");
      }
    }

    // Identity changes would invalidate existing bookings (stations, fare,
    // journey date) and inventory (keyed by schedule + journey date).
    const identityChanged = trainIdChanged || routeIdChanged || departureChanged;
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

    if (arrivalAt.getTime() <= departureAt.getTime()) {
      throw new ValidationError("arrivalAt must be after departureAt");
    }

    // Historical schedules stay editable for unrelated changes (fare,
    // status); only a departure actually being moved into the past is
    // rejected. Absolute Date comparison is timezone-independent.
    if (departureChanged && isExpired(departureAt)) {
      throw new ValidationError("Departure must be in the future");
    }

    if (departureChanged || arrivalChanged || routeIdChanged) {
      const effectiveRoute = routeIdChanged && targetRoute ? targetRoute : currentRoute;
      assertRouteDuration(departureAt, arrivalAt, effectiveRoute.stops);
    }

    // Re-checking after reactivation prevents a cancelled/inactive schedule
    // from being switched back on inside another active schedule's window.
    const reactivated =
      (schedule.status === "CANCELLED" &&
        input.status !== undefined &&
        input.status !== "CANCELLED") ||
      (schedule.isActive === false && input.isActive === true);

    if (trainIdChanged || departureChanged || arrivalChanged || reactivated) {
      await assertNoTrainOverlap(
        input.trainId ?? String(schedule.trainId),
        departureAt,
        arrivalAt,
        id,
      );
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
