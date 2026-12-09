import { Types } from "mongoose";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/api-error";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { coachRepository } from "@/repositories/coach.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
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

  async getById(id: string) {
    const coach = await coachRepository.findById(id);
    if (!coach) throw new NotFoundError("Coach");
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
    // TODO: block deletion when seats or reservations reference it.
    return coachRepository.deleteById(id);
  },
};
