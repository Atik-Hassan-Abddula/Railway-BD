import { Types } from "mongoose";
import { GLOBAL_ROLES, STATION_SCOPED_ROLES } from "@/config/roles.config";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/api-error";
import { getAssignedStationIds, type CurrentUser } from "@/lib/session";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { bookingRepository } from "@/repositories/booking.repository";
import { coachRepository } from "@/repositories/coach.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import type { CreateSeatInput, SeatListQuery, UpdateSeatInput } from "@/validations/seat.schema";

interface BulkInsertError {
  code?: unknown;
  result?: { insertedCount?: number };
}

function isDuplicateKeyError(error: unknown): error is BulkInsertError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

/**
 * Station scope for rolling-stock mutations: a coach belongs to a train that
 * must serve at least one of the caller's assigned stations. Admins bypass.
 */
async function assertCoachStationScope(user: CurrentUser, trainId: string): Promise<void> {
  if (GLOBAL_ROLES.includes(user.role)) return;

  if (!STATION_SCOPED_ROLES.includes(user.role)) {
    throw new ForbiddenError("You are not allowed to manage seats");
  }

  const stationIds = await getAssignedStationIds(user.id);
  const routeIds = stationIds.length
    ? await routeRepository.findIdsByStationIds(stationIds)
    : [];
  const trainIds = routeIds.length
    ? await scheduleRepository.findTrainIdsByRouteIds(routeIds)
    : [];
  if (!trainIds.includes(trainId)) {
    throw new ForbiddenError("This coach is not associated with your assigned stations");
  }
}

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

    if (input.coachId && input.coachId !== String(seat.coachId)) {
      // Reservations and passenger records point at this seat; moving it to
      // another coach would detach them from the correct journey inventory.
      const [reservations, passengers] = await Promise.all([
        bookingRepository.countSeatReservationsBySeatId(id),
        bookingRepository.countPassengersBySeatId(id),
      ]);
      if (reservations > 0 || passengers > 0) {
        throw new ConflictError(
          "Seat cannot move to another coach while reservations or passengers reference it",
        );
      }
    }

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

    // Reservations and passengers are historical business records.
    const [reservations, passengers] = await Promise.all([
      bookingRepository.countSeatReservationsBySeatId(id),
      bookingRepository.countPassengersBySeatId(id),
    ]);
    if (reservations > 0 || passengers > 0) {
      throw new ConflictError(
        "Seat cannot be deleted while reservations or passengers reference it",
      );
    }

    return seatRepository.deleteById(id);
  },

  /**
   * Creates the missing numbered seats (1..capacity) for a coach.
   *
   * Idempotent: existing numbers are never overwritten or deleted. Station
   * managers may only generate seats for coaches whose train serves one of
   * their assigned stations. A concurrent generation is reported from the
   * persisted state instead of a raw duplicate-key error.
   */
  async generateForCoach(user: CurrentUser, coachId: string) {
    const coach = await coachRepository.findById(coachId);
    if (!coach) throw new NotFoundError("Coach");
    if (coach.isActive === false) {
      throw new ConflictError("Cannot generate seats for an inactive coach");
    }

    await assertCoachStationScope(user, String(coach.trainId));

    const existing = await seatRepository.listAllByCoach(coachId);
    const existingNumbers = new Set(existing.map((seat) => seat.seatNumber));

    const toCreate = [];
    for (let index = 1; index <= coach.capacity; index += 1) {
      const seatNumber = String(index);
      if (existingNumbers.has(seatNumber)) continue;
      toCreate.push({ coachId: coach._id, seatNumber, order: index });
    }

    if (toCreate.length === 0) {
      return { created: 0, skipped: coach.capacity };
    }

    let created: number;
    try {
      created = (await seatRepository.createMany(toCreate)).length;
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      // A concurrent request may have created the same numbered seats.
      const after = await seatRepository.listAllByCoach(coachId);
      const afterNumbers = new Set(after.map((seat) => seat.seatNumber));
      const complete = Array.from({ length: coach.capacity }, (_, index) =>
        String(index + 1),
      ).every((seatNumber) => afterNumbers.has(seatNumber));
      if (!complete) {
        throw new ConflictError(
          "Seat generation could not be completed because of a concurrent change. Please retry.",
        );
      }
      created = error.result?.insertedCount ?? 0;
    }

    // skipped = target numbers not created by this request (already present
    // before it, or created concurrently).
    return { created, skipped: coach.capacity - created };
  },
};
