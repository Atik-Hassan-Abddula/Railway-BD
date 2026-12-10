import { ConflictError, NotFoundError } from "@/lib/api-error";
import { coachRepository } from "@/repositories/coach.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { trainRepository } from "@/repositories/train.repository";
import type { CreateTrainInput, TrainListQuery, UpdateTrainInput } from "@/validations/train.schema";

export const trainService = {
  async list(query: TrainListQuery) {
    return trainRepository.list(query);
  },

  async getById(id: string) {
    const train = await trainRepository.findById(id);
    if (!train) throw new NotFoundError("Train");
    return train;
  },

  async create(input: CreateTrainInput) {
    const existing = await trainRepository.findByCode(input.code);
    if (existing) throw new ConflictError(`A train with code "${input.code}" already exists`);
    return trainRepository.create(input);
  },

  async update(id: string, input: UpdateTrainInput) {
    const train = await trainRepository.findById(id);
    if (!train) throw new NotFoundError("Train");

    if (input.code) {
      const byCode = await trainRepository.findByCode(input.code);
      if (byCode && String(byCode._id) !== id) {
        throw new ConflictError(`A train with code "${input.code}" already exists`);
      }
    }

    return trainRepository.updateById(id, input);
  },

  async remove(id: string) {
    const train = await trainRepository.findById(id);
    if (!train) throw new NotFoundError("Train");

    // Coaches own seats/reservations and schedules own bookings/inventory, so
    // either reference makes deletion unsafe. There is no cascade delete.
    const [coaches, schedules] = await Promise.all([
      coachRepository.countByTrainId(id),
      scheduleRepository.countByTrainId(id),
    ]);
    if (coaches > 0 || schedules > 0) {
      throw new ConflictError(
        "Train cannot be deleted while coaches or schedules reference it",
      );
    }

    return trainRepository.deleteById(id);
  },
};
