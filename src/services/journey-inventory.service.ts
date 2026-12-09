import { Types } from "mongoose";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/api-error";
import { coachRepository } from "@/repositories/coach.repository";
import { journeyInventoryRepository } from "@/repositories/journey-inventory.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import { trainRepository } from "@/repositories/train.repository";
import { parseDateKey, toDateKey } from "@/utils/date-time";
import type {
  CreateJourneyInventoryInput,
  JourneyInventoryListQuery,
  UpdateJourneyInventoryInput,
} from "@/validations/journey-inventory.schema";

async function countConfiguredSeats(trainId: string): Promise<number> {
  const coaches = await coachRepository.listByTrain(trainId);
  let count = 0;
  for (const coach of coaches) {
    count += (await seatRepository.listByCoach(String(coach._id))).length;
  }
  return count;
}

export const journeyInventoryService = {
  async list(query: JourneyInventoryListQuery) {
    return journeyInventoryRepository.list({
      page: query.page,
      limit: query.limit,
      scheduleId: query.scheduleId,
      journeyDate: query.journeyDate ? parseDateKey(query.journeyDate) : undefined,
      status: query.status,
    });
  },

  async getById(id: string) {
    const inventory = await journeyInventoryRepository.findById(id);
    if (!inventory) throw new NotFoundError("Journey inventory");
    return inventory;
  },

  async create(input: CreateJourneyInventoryInput) {
    const schedule = await scheduleRepository.findById(input.scheduleId);
    if (!schedule) throw new ValidationError("Schedule does not exist");
    if (schedule.status === "CANCELLED") {
      throw new ValidationError("Cannot create inventory for a cancelled schedule");
    }
    if (schedule.departureAt.getTime() <= Date.now()) {
      throw new ValidationError("Cannot create inventory for a schedule that already departed");
    }
    if (input.journeyDate !== toDateKey(schedule.departureAt)) {
      throw new ValidationError("Journey date must match the schedule departure date");
    }

    const train = await trainRepository.findById(String(schedule.trainId));
    if (!train) throw new ValidationError("Train does not exist");

    const configuredSeats = await countConfiguredSeats(String(schedule.trainId));
    if (configuredSeats === 0) {
      throw new ValidationError("Configure coaches and seats for this train first");
    }
    if (input.totalSeats !== undefined && input.totalSeats > configuredSeats) {
      throw new ValidationError(`totalSeats cannot exceed the ${configuredSeats} configured seats`);
    }

    const journeyDate = parseDateKey(input.journeyDate);
    const existing = await journeyInventoryRepository.findByScheduleAndDate(
      input.scheduleId,
      journeyDate,
    );
    if (existing) {
      throw new ConflictError("Inventory already exists for this schedule and journey date");
    }

    const totalSeats = input.totalSeats ?? configuredSeats;
    return journeyInventoryRepository.create({
      ...input,
      scheduleId: new Types.ObjectId(input.scheduleId),
      journeyDate,
      totalSeats,
      availableSeats: totalSeats,
    });
  },

  async update(id: string, input: UpdateJourneyInventoryInput) {
    const inventory = await journeyInventoryRepository.findById(id);
    if (!inventory) throw new NotFoundError("Journey inventory");

    const capacityChanging =
      input.totalSeats !== undefined && input.totalSeats !== inventory.totalSeats;

    if (!capacityChanging) {
      return journeyInventoryRepository.updateById(id, input);
    }

    const activeReservations = await journeyInventoryRepository.countActiveReservations(id);
    if (activeReservations > 0) {
      throw new ConflictError(
        `Cannot change capacity while ${activeReservations} seat reservation(s) are active`,
      );
    }

    const schedule = await scheduleRepository.findById(String(inventory.scheduleId));
    if (!schedule) throw new ValidationError("Schedule does not exist");
    const configuredSeats = await countConfiguredSeats(String(schedule.trainId));
    if ((input.totalSeats ?? 0) > configuredSeats) {
      throw new ValidationError(`totalSeats cannot exceed the ${configuredSeats} configured seats`);
    }

    const updated = await journeyInventoryRepository.updateCapacityIfUnused(
      id,
      input.totalSeats as number,
    );
    if (!updated) {
      throw new ConflictError("Inventory capacity changed concurrently; retry the request");
    }

    const rest = { ...input };
    delete rest.totalSeats;
    if (Object.keys(rest).length > 0) {
      return journeyInventoryRepository.updateById(id, rest);
    }
    return updated;
  },
};
