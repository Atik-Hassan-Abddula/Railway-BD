import { Types } from "mongoose";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/api-error";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { coachRepository } from "@/repositories/coach.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import type { CreateSeatInput, SeatListQuery, UpdateSeatInput } from "@/validations/seat.schema";

export const seatService = {
  async list(query: SeatListQuery, scopeIds: string[] | null = null) {
    if (!scopeIds) return seatRepository.list(query);

    const routeIds = await routeRepository.findIdsByStationIds(scopeIds);
    const trainIds =
      routeIds.length > 0 ? await scheduleRepository.findTrainIdsByRouteIds(routeIds) : [];
    const coachIds =
      trainIds.length > 0 ? await coachRepository.findIdsByTrainIds(trainIds) : [];

    if (coachIds.length === 0 || (query.coachId && !coachIds.includes(query.coachId))) {
      return emptyPaginatedResult(query.page, query.limit);
    }

    return seatRepository.list({
      ...query,
      coachIds: query.coachId ? [query.coachId] : coachIds,
    });
  },

  async getById(id: string) {
    const seat = await seatRepository.findById(id);
    if (!seat) throw new NotFoundError("Seat");
    return seat;
  },

  async create(input: CreateSeatInput) {
    const coach = await coachRepository.findById(input.coachId);
    if (!coach) throw new ValidationError("Coach does not exist");

    const existing = await seatRepository.findByCoachAndNumber(input.coachId, input.seatNumber);
    if (existing) throw new ConflictError(`Seat "${input.seatNumber}" already exists in this coach`);

    return seatRepository.create({ ...input, coachId: new Types.ObjectId(input.coachId) });
  },

  async update(id: string, input: UpdateSeatInput) {
    const seat = await seatRepository.findById(id);
    if (!seat) throw new NotFoundError("Seat");

    const coachId = input.coachId ?? String(seat.coachId);
    const seatNumber = input.seatNumber ?? seat.seatNumber;
    const byNumber = await seatRepository.findByCoachAndNumber(coachId, seatNumber);
    if (byNumber && String(byNumber._id) !== id) {
      throw new ConflictError(`Seat "${seatNumber}" already exists in this coach`);
    }

    const { coachId: coachIdInput, ...rest } = input;
    return seatRepository.updateById(id, {
      ...rest,
      ...(coachIdInput ? { coachId: new Types.ObjectId(coachIdInput) } : {}),
    });
  },

  async remove(id: string) {
    const seat = await seatRepository.findById(id);
    if (!seat) throw new NotFoundError("Seat");
    // TODO: block deletion when reservations reference it.
    return seatRepository.deleteById(id);
  },

  /**
   * Starter helper: creates the missing numbered seats (1..capacity) for a
   * coach. Safe to re-run - existing seat numbers are skipped.
   */
  async generateForCoach(coachId: string) {
    const coach = await coachRepository.findById(coachId);
    if (!coach) throw new NotFoundError("Coach");

    const existing = await seatRepository.listByCoach(coachId);
    const existingNumbers = new Set(existing.map((seat) => seat.seatNumber));

    const toCreate = [];
    for (let index = 1; index <= coach.capacity; index += 1) {
      const seatNumber = String(index);
      if (existingNumbers.has(seatNumber)) continue;
      toCreate.push({ coachId, seatNumber, order: index });
    }

    const created = [];
    for (const seat of toCreate) {
      created.push(
        await seatRepository.create({
          coachId: coach._id,
          seatNumber: seat.seatNumber,
          order: seat.order,
        }),
      );
    }
    return { created: created.length, skipped: coach.capacity - toCreate.length };
  },
};
