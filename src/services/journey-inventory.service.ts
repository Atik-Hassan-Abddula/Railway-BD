import { Types } from "mongoose";
import {
  ConflictError,
  InternalServerError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-error";
import { coachRepository } from "@/repositories/coach.repository";
import { journeyInventoryRepository } from "@/repositories/journey-inventory.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import { trainRepository } from "@/repositories/train.repository";
import { parseDateKey, toDateKey } from "@/utils/date-time";
import type {
  CreateJourneyInventoryInput,
  GenerateJourneyInventoryInput,
  InventoryAvailabilityQuery,
  JourneyInventoryListQuery,
  UpdateJourneyInventoryInput,
} from "@/validations/journey-inventory.schema";

/** Mirrors the max totalSeats accepted by the inventory schemas. */
const MAX_CONFIGURED_SEATS = 100_000;

interface ConfiguredSeats {
  coachCount: number;
  seatCount: number;
}

async function countConfiguredSeats(trainId: string): Promise<ConfiguredSeats> {
  const coaches = await coachRepository.listByTrain(trainId);
  let seatCount = 0;
  for (const coach of coaches) {
    seatCount += (await seatRepository.listByCoach(String(coach._id))).length;
  }
  return { coachCount: coaches.length, seatCount };
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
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

  /**
   * Read-only departure availability. `reservedSeats` is derived from the
   * stored counters (total - available) and includes held and confirmed
   * reservations; it never exposes seat, passenger or payment details.
   */
  async getAvailability(query: InventoryAvailabilityQuery) {
    const inventory = await journeyInventoryRepository.findByScheduleAndDate(
      query.scheduleId,
      parseDateKey(query.journeyDate),
    );
    if (!inventory) throw new NotFoundError("Journey inventory");

    return {
      scheduleId: String(inventory.scheduleId),
      journeyDate: query.journeyDate,
      totalSeats: inventory.totalSeats,
      availableSeats: inventory.availableSeats,
      reservedSeats: inventory.totalSeats - inventory.availableSeats,
      status: inventory.status,
    };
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

    const configured = await countConfiguredSeats(String(schedule.trainId));
    if (configured.seatCount === 0) {
      throw new ValidationError("Configure coaches and seats for this train first");
    }
    if (input.totalSeats !== undefined && input.totalSeats > configured.seatCount) {
      throw new ValidationError(
        `totalSeats cannot exceed the ${configured.seatCount} configured seats`,
      );
    }

    const journeyDate = parseDateKey(input.journeyDate);
    const existing = await journeyInventoryRepository.findByScheduleAndDate(
      input.scheduleId,
      journeyDate,
    );
    if (existing) {
      throw new ConflictError("Inventory already exists for this schedule and journey date");
    }

    const totalSeats = input.totalSeats ?? configured.seatCount;
    return journeyInventoryRepository.create({
      ...input,
      scheduleId: new Types.ObjectId(input.scheduleId),
      journeyDate,
      totalSeats,
      availableSeats: totalSeats,
    });
  },

  /**
   * Idempotently creates the departure inventory for one schedule + date.
   * Existing documents are returned untouched: counters, status,
   * reservations and bookings are never reset or modified.
   *
   * The unique {scheduleId, journeyDate} index is authoritative. Standalone
   * MongoDB has no transactions, so a duplicate-key race is resolved by
   * re-reading the document that won the index.
   */
  async generateForSchedule(input: GenerateJourneyInventoryInput) {
    const schedule = await scheduleRepository.findById(input.scheduleId);
    if (!schedule) throw new ValidationError("Schedule does not exist");
    if (input.journeyDate !== toDateKey(schedule.departureAt)) {
      throw new ValidationError("Journey date must match the schedule departure date");
    }

    const journeyDate = parseDateKey(input.journeyDate);
    const existing = await journeyInventoryRepository.findByScheduleAndDate(
      input.scheduleId,
      journeyDate,
    );
    // An existing departure is returned even if the schedule later became
    // cancelled/inactive/departed - the request mutates nothing.
    if (existing) return { created: false, inventory: existing };

    if (schedule.status === "CANCELLED") {
      throw new ValidationError("Cannot generate inventory for a cancelled schedule");
    }
    if (schedule.isActive === false) {
      throw new ValidationError("Cannot generate inventory for an inactive schedule");
    }
    if (schedule.departureAt.getTime() <= Date.now()) {
      throw new ValidationError(
        "Cannot generate inventory for a schedule that already departed",
      );
    }

    const train = await trainRepository.findById(String(schedule.trainId));
    if (!train) throw new ValidationError("Train does not exist");
    if (train.isActive === false || train.status === "INACTIVE") {
      throw new ValidationError("Train is inactive");
    }

    const configured = await countConfiguredSeats(String(schedule.trainId));
    if (configured.coachCount === 0) {
      throw new ValidationError("No active coaches are configured for this train");
    }
    if (configured.seatCount === 0) {
      throw new ValidationError("No active seats are configured for this train");
    }
    if (configured.seatCount > MAX_CONFIGURED_SEATS) {
      throw new ValidationError(
        `Configured seat capacity cannot exceed ${MAX_CONFIGURED_SEATS}`,
      );
    }

    try {
      const inventory = await journeyInventoryRepository.create({
        scheduleId: new Types.ObjectId(input.scheduleId),
        journeyDate,
        totalSeats: configured.seatCount,
        availableSeats: configured.seatCount,
        status: "OPEN",
      });
      return { created: true, inventory };
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      // Another request won the unique-index race.
      const raced = await journeyInventoryRepository.findByScheduleAndDate(
        input.scheduleId,
        journeyDate,
      );
      if (!raced) {
        throw new InternalServerError("Inventory could not be created; please retry");
      }
      return { created: false, inventory: raced };
    }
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
    const configured = await countConfiguredSeats(String(schedule.trainId));
    if ((input.totalSeats ?? 0) > configured.seatCount) {
      throw new ValidationError(
        `totalSeats cannot exceed the ${configured.seatCount} configured seats`,
      );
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
