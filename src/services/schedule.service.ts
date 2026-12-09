import { Types } from "mongoose";
import { NotFoundError, ValidationError } from "@/lib/api-error";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { trainRepository } from "@/repositories/train.repository";
import type {
  CreateScheduleInput,
  ScheduleListQuery,
  UpdateScheduleInput,
} from "@/validations/schedule.schema";

export const scheduleService = {
  async list(query: ScheduleListQuery) {
    return scheduleRepository.list(query);
  },

  async getById(id: string) {
    const schedule = await scheduleRepository.findById(id);
    if (!schedule) throw new NotFoundError("Schedule");
    return schedule;
  },

  async create(input: CreateScheduleInput) {
    const [train, route] = await Promise.all([
      trainRepository.findById(input.trainId),
      routeRepository.findById(input.routeId),
    ]);
    if (!train) throw new ValidationError("Train does not exist");
    if (!route) throw new ValidationError("Route does not exist");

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
