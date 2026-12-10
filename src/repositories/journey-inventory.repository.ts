import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import {
  JourneyInventoryModel,
  type JourneyInventory,
} from "@/models/journey-inventory.model";
import { SeatReservationModel } from "@/models/seat-reservation.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface JourneyInventoryListParams {
  page: number;
  limit: number;
  scheduleId?: string;
  journeyDate?: Date;
  status?: string;
}

export const journeyInventoryRepository = {
  async list(params: JourneyInventoryListParams) {
    await connectToDatabase();
    const filter: QueryFilter<JourneyInventory> = {};
    if (params.scheduleId) filter.scheduleId = params.scheduleId;
    if (params.journeyDate) filter.journeyDate = params.journeyDate;
    if (params.status) filter.status = params.status as JourneyInventory["status"];

    const [items, total] = await Promise.all([
      JourneyInventoryModel.find(filter)
        .sort({ journeyDate: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      JourneyInventoryModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return JourneyInventoryModel.findById(id).lean();
  },

  async findByScheduleAndDate(scheduleId: string, journeyDate: Date) {
    await connectToDatabase();
    return JourneyInventoryModel.findOne({ scheduleId, journeyDate }).lean();
  },

  /** Batch lookup used by public search to avoid one query per schedule. */
  async findByScheduleIdsAndDate(scheduleIds: string[], journeyDate: Date) {
    await connectToDatabase();
    if (scheduleIds.length === 0) return [];
    return JourneyInventoryModel.find({
      scheduleId: { $in: scheduleIds },
      journeyDate,
    }).lean();
  },

  async countByScheduleId(scheduleId: string) {
    await connectToDatabase();
    return JourneyInventoryModel.countDocuments({ scheduleId });
  },

  async create(data: Partial<JourneyInventory>) {
    await connectToDatabase();
    return JourneyInventoryModel.create(data);
  },

  async updateById(id: string, data: Partial<JourneyInventory>) {
    await connectToDatabase();
    return JourneyInventoryModel.findByIdAndUpdate(id, data, {
      new: true,
      runValidators: true,
    }).lean();
  },

  /**
   * Changes capacity only when no seat is currently held/confirmed
   * (`availableSeats === totalSeats`). This makes the check race-safe.
   */
  async updateCapacityIfUnused(id: string, totalSeats: number) {
    await connectToDatabase();
    return JourneyInventoryModel.findOneAndUpdate(
      { _id: id, $expr: { $eq: ["$availableSeats", "$totalSeats"] } },
      { $set: { totalSeats, availableSeats: totalSeats } },
      { new: true, runValidators: true },
    ).lean();
  },

  /** HELD (not expired) + CONFIRMED reservations for an inventory. */
  async countActiveReservations(inventoryId: string, now: Date = new Date()) {
    await connectToDatabase();
    return SeatReservationModel.countDocuments({
      journeyInventoryId: inventoryId,
      $or: [
        { status: "CONFIRMED" },
        { status: "HELD", expiresAt: { $gt: now } },
      ],
    });
  },
};
