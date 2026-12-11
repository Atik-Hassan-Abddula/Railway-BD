import { Types } from "mongoose";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-error";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { coachRepository } from "@/repositories/coach.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import { trainRepository } from "@/repositories/train.repository";
import type { CoachListQuery, CreateCoachInput, UpdateCoachInput } from "@/validations/coach.schema";

export const coachService = {
  async list(query: CoachListQuery, scopeIds: string[] | null = null) {
    if (!scopeIds) return coachRepository.list(query);

    const routeIds = await routeRepository.findIdsByStationIds(scopeIds);
    const trainIds =
      routeIds.length > 0 ? await scheduleRepository.findTrainIdsByRouteIds(routeIds) : [];

    if (trainIds.length === 0 || (query.trainId && !trainIds.includes(query.trainId))) {
      return emptyPaginatedResult(query.page, query.limit);
    }

    return coachRepository.list({
      ...query,
      trainIds: query.trainId ? [query.trainId] : trainIds,
    });
  },

  async getById(id: string, scopeIds: string[] | null = null) {
    const coach = await coachRepository.findById(id);
    if (!coach) throw new NotFoundError("Coach");

    // Station-scoped staff may only read coaches of trains serving their
    // assigned stations, mirroring the list endpoint. Passengers are global.
    if (scopeIds) {
      const routeIds = await routeRepository.findIdsByStationIds(scopeIds);
      const trainIds =
        routeIds.length > 0
          ? await scheduleRepository.findTrainIdsByRouteIds(routeIds)
          : [];
      if (!trainIds.includes(String(coach.trainId))) {
        throw new ForbiddenError("This coach is not associated with your stations");
      }
    }

    return coach;
  },

  async create(input: CreateCoachInput) {
    const train = await trainRepository.findById(input.trainId);
    if (!train) throw new ValidationError("Train does not exist");

    const existing = await coachRepository.findByTrainAndCode(input.trainId, input.code);
    if (existing) throw new ConflictError(`Coach "${input.code}" already exists on this train`);

    return coachRepository.create({ ...input, trainId: new Types.ObjectId(input.trainId) });
  },

  async update(id: string, input: UpdateCoachInput) {
    const coach = await coachRepository.findById(id);
    if (!coach) throw new NotFoundError("Coach");

    if (input.trainId) {
      const train = await trainRepository.findById(input.trainId);
      if (!train) throw new ValidationError("Train does not exist");
    }

    const trainChanged =
      input.trainId !== undefined && input.trainId !== String(coach.trainId);

    // Seats and their reservations belong to the coach: they cannot follow it
    // to another train, and a capacity below the existing seat count would
    // silently invalidate seats. Seats are never deleted automatically.
    const seatCount =
      trainChanged || input.capacity !== undefined
        ? await seatRepository.countByCoachId(id)
        : 0;
    if (trainChanged && seatCount > 0) {
      throw new ConflictError("Coach cannot move to another train while seats reference it");
    }
    if (input.capacity !== undefined && input.capacity < seatCount) {
      throw new ConflictError("Coach capacity cannot be lower than its existing seat count");
    }

    const trainId = input.trainId ?? String(coach.trainId);
    const code = input.code ?? coach.code;
    const byCode = await coachRepository.findByTrainAndCode(trainId, code);
    if (byCode && String(byCode._id) !== id) {
      throw new ConflictError(`Coach "${code}" already exists on this train`);
    }

    const { trainId: trainIdInput, ...rest } = input;
    return coachRepository.updateById(id, {
      ...rest,
      ...(trainIdInput ? { trainId: new Types.ObjectId(trainIdInput) } : {}),
    });
  },

  async remove(id: string) {
    const coach = await coachRepository.findById(id);
    if (!coach) throw new NotFoundError("Coach");

    // Seats carry reservations and passenger assignments; no cascade delete.
    const seats = await seatRepository.countByCoachId(id);
    if (seats > 0) {
      throw new ConflictError("Coach cannot be deleted while seats reference it");
    }

    return coachRepository.deleteById(id);
  },
};
