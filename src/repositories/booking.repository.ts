import type { QueryFilter, UpdateQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { BookingModel, type Booking } from "@/models/booking.model";
import { FareRuleModel } from "@/models/fare-rule.model";
import { JourneyInventoryModel } from "@/models/journey-inventory.model";
import { PassengerModel, type Passenger } from "@/models/passenger.model";
import { SeatReservationModel, type SeatReservation } from "@/models/seat-reservation.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface BookingListParams {
  page: number;
  limit: number;
  status?: string;
  userId?: string;
}

interface PassengerListParams {
  page: number;
  limit: number;
  userId?: string;
  bookingId?: string;
}

export const bookingRepository = {
  async create(data: Partial<Booking>) {
    await connectToDatabase();
    return BookingModel.create(data);
  },

  async findById(id: string) {
    await connectToDatabase();
    return BookingModel.findById(id).lean();
  },

  async findByReference(reference: string) {
    await connectToDatabase();
    return BookingModel.findOne({ reference }).lean();
  },

  async findByIdForUser(id: string, userId: string) {
    await connectToDatabase();
    return BookingModel.findOne({ _id: id, userId }).lean();
  },

  async list(params: BookingListParams) {
    await connectToDatabase();
    const filter: QueryFilter<Booking> = {};
    if (params.status) filter.status = params.status as Booking["status"];
    if (params.userId) filter.userId = params.userId;

    const [items, total] = await Promise.all([
      BookingModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      BookingModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async updateById(id: string, update: UpdateQuery<Booking>) {
    await connectToDatabase();
    return BookingModel.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
  },

  async deleteById(id: string) {
    await connectToDatabase();
    return BookingModel.findByIdAndDelete(id).lean();
  },

  async findExpiredPending(now: Date = new Date()) {
    await connectToDatabase();
    return BookingModel.find({ status: "PENDING", expiresAt: { $lte: now } }).lean();
  },

  // --- Passengers ---------------------------------------------------------

  async createPassengers(docs: Partial<Passenger>[]) {
    await connectToDatabase();
    return PassengerModel.insertMany(docs);
  },

  async findPassengersByIds(ids: string[]) {
    await connectToDatabase();
    return PassengerModel.find({ _id: { $in: ids } }).lean();
  },

  async listPassengers(params: PassengerListParams) {
    await connectToDatabase();
    const filter: QueryFilter<Passenger> = {};
    if (params.userId) filter.userId = params.userId;
    if (params.bookingId) filter.bookingId = params.bookingId;

    const [items, total] = await Promise.all([
      PassengerModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      PassengerModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findPassengerById(id: string) {
    await connectToDatabase();
    return PassengerModel.findById(id).lean();
  },

  async updatePassenger(id: string, data: Partial<Passenger>) {
    await connectToDatabase();
    return PassengerModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },

  async deletePassenger(id: string) {
    await connectToDatabase();
    return PassengerModel.findByIdAndDelete(id).lean();
  },

  async deletePassengersByIds(ids: string[]) {
    await connectToDatabase();
    return PassengerModel.deleteMany({ _id: { $in: ids } });
  },

  // --- Journey inventory & seat holds --------------------------------------

  async findInventory(scheduleId: string, journeyDate: Date) {
    await connectToDatabase();
    return JourneyInventoryModel.findOne({ scheduleId, journeyDate }).lean();
  },

  /** Atomically reserves inventory seats; returns false when sold out. */
  async reserveInventorySeats(inventoryId: string, count: number): Promise<boolean> {
    await connectToDatabase();
    const result = await JourneyInventoryModel.updateOne(
      { _id: inventoryId, status: "OPEN", availableSeats: { $gte: count } },
      { $inc: { availableSeats: -count } },
    );
    return result.modifiedCount === 1;
  },

  async releaseInventorySeats(inventoryId: string, count: number) {
    await connectToDatabase();
    return JourneyInventoryModel.updateOne(
      { _id: inventoryId },
      { $inc: { availableSeats: count } },
    );
  },

  async listReservedSeatIds(inventoryId: string): Promise<string[]> {
    await connectToDatabase();
    const ids = await SeatReservationModel.find({
      journeyInventoryId: inventoryId,
      status: { $in: ["HELD", "CONFIRMED"] },
    }).distinct("seatId");
    return ids.map(String);
  },

  async createSeatReservations(docs: Partial<SeatReservation>[]) {
    await connectToDatabase();
    return SeatReservationModel.insertMany(docs);
  },

  async findSeatReservationsByIds(ids: string[]) {
    await connectToDatabase();
    return SeatReservationModel.find({ _id: { $in: ids } }).lean();
  },

  async deleteSeatReservationsByIds(ids: string[]) {
    await connectToDatabase();
    return SeatReservationModel.deleteMany({ _id: { $in: ids } });
  },

  // --- Fare rules ---------------------------------------------------------

  async findActiveFareRule(now: Date = new Date()) {
    await connectToDatabase();
    return FareRuleModel.findOne({
      isActive: true,
      effectiveFrom: { $lte: now },
      $or: [
        { effectiveTo: { $exists: false } },
        { effectiveTo: null },
        { effectiveTo: { $gte: now } },
      ],
    })
      .sort({ effectiveFrom: -1 })
      .lean();
  },
};
