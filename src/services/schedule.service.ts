import { Types } from "mongoose";
import { NotFoundError, ValidationError } from "@/lib/api-error";
import { assertStationScope, type CurrentUser } from "@/lib/session";
import { emptyPaginatedResult } from "@/repositories/base.repository";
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

  async update(id: string, input: UpdateScheduleInput) {
    const schedule = await scheduleRepository.findById(id);
    if (!schedule) throw new NotFoundError("Schedule");

    if (input.trainId && !(await trainRepository.findById(input.trainId))) {
      throw new ValidationError("Train does not exist");
    }
    if (input.routeId && !(await routeRepository.findById(input.routeId))) {
      throw new ValidationError("Route does not exist");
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

  async remove(id: string) {
    const schedule = await scheduleRepository.findById(id);
    if (!schedule) throw new NotFoundError("Schedule");
    // TODO: block deletion when bookings reference it.
    return scheduleRepository.deleteById(id);
  },
};
