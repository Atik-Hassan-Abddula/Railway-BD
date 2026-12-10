import type { QueryFilter, UpdateQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { BookingModel, type Booking } from "@/models/booking.model";
import { JourneyInventoryModel } from "@/models/journey-inventory.model";
import { PassengerModel, type Passenger } from "@/models/passenger.model";
import { SeatReservationModel, type SeatReservation } from "@/models/seat-reservation.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface BookingListParams {
  page: number;
  limit: number;
  status?: string;
  userId?: string;
  stationIds?: string[];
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
    if (params.stationIds) {
      filter.$or = [
        { fromStationId: { $in: params.stationIds } },
        { toStationId: { $in: params.stationIds } },
      ];
    }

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

  /**
   * Atomically moves a booking between states. Returns null when another
   * request already changed the status (prevents double processing).
   */
  async transitionStatus(
    id: string,
    fromStatuses: Booking["status"][],
    update: UpdateQuery<Booking>,
  ) {
    await connectToDatabase();
    return BookingModel.findOneAndUpdate(
      { _id: id, status: { $in: fromStatuses } },
      update,
      { new: true, runValidators: true },
    ).lean();
  },

  /**
   * Confirms a PENDING booking exactly once (payment success path).
   *
   * The expiry condition is part of the atomic update itself, so an expired
   * hold can never be confirmed even when a previous service-layer check
   * passed. Bookings without `expiresAt` keep the existing policy: they are
   * treated as having no expiry.
   */
  async confirmIfPending(id: string, now: Date = new Date()) {
    await connectToDatabase();
    return BookingModel.findOneAndUpdate(
      {
        _id: id,
        status: "PENDING",
        $or: [{ expiresAt: { $gt: now } }, { expiresAt: null }],
      },
      {
        $set: {
          status: "CONFIRMED",
          paymentStatus: "PAID",
          confirmedAt: now,
        },
      },
      { new: true, runValidators: true },
    ).lean();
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
      $or: [
        { status: "CONFIRMED" },
        // Expired HELD rows are ignored even before cleanup runs.
        { status: "HELD", expiresAt: { $gt: new Date() } },
      ],
    }).distinct("seatId");
    return ids.map(String);
  },

  async findExpiredHeldReservations(inventoryId?: string, now: Date = new Date()) {
    await connectToDatabase();
    const filter: QueryFilter<SeatReservation> = {
      status: "HELD",
      expiresAt: { $lte: now },
    };
    if (inventoryId) filter.journeyInventoryId = inventoryId;
    // Bounded work per run; repeated runs drain the backlog.
    return SeatReservationModel.find(filter).limit(500).lean();
  },

  /**
   * Marks held seats as confirmed once their booking has been paid.
   *
   * Only HELD rows that are still unexpired at `now` can transition.
   * RELEASED, EXPIRED and already-CONFIRMED rows are left untouched, so the
   * operation is safe to retry. Reservations without `expiresAt` follow the
   * same policy as bookings: no expiry.
   */
  async confirmSeatReservations(ids: string[], now: Date = new Date()) {
    await connectToDatabase();
    return SeatReservationModel.updateMany(
      {
        _id: { $in: ids },
        status: "HELD",
        $or: [{ expiresAt: { $gt: now } }, { expiresAt: null }],
      },
      { $set: { status: "CONFIRMED", expiresAt: null } },
    );
  },

  /**
   * Cleanup/recovery-only promotion of HELD reservations for a booking that is
   * already CONFIRMED or COMPLETED (and therefore already paid).
   *
   * It intentionally completes the seat state even when the hold has expired:
   * the seats are sold, so releasing them would wrongly restore inventory. It
   * must never be called from payment application - a PAID but unapplied
   * payment must not use this to revive an expired HELD reservation. Callers
   * are responsible for checking the booking status first.
   */
  async confirmSeatReservationsForConfirmedBooking(ids: string[]) {
    await connectToDatabase();
    return SeatReservationModel.updateMany(
      { _id: { $in: ids }, status: "HELD" },
      { $set: { status: "CONFIRMED", expiresAt: null } },
    );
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

  /**
   * Deletes only HELD reservations, atomically. Used when releasing holds so a
   * reservation confirmed concurrently can never be deleted; the returned
   * `deletedCount` is therefore safe for restoring inventory exactly once.
   */
  async deleteHeldSeatReservationsByIds(ids: string[]) {
    await connectToDatabase();
    return SeatReservationModel.deleteMany({ _id: { $in: ids }, status: "HELD" });
  },

  // --- Reference checks used before master-data deletion -------------------

  async countByScheduleId(scheduleId: string) {
    await connectToDatabase();
    return BookingModel.countDocuments({ scheduleId });
  },

  /** Bookings that board at or travel to a station. */
  async countByStationId(stationId: string) {
    await connectToDatabase();
    return BookingModel.countDocuments({
      $or: [{ fromStationId: stationId }, { toStationId: stationId }],
    });
  },

  async countSeatReservationsBySeatId(seatId: string) {
    await connectToDatabase();
    return SeatReservationModel.countDocuments({ seatId });
  },

  async countPassengersBySeatId(seatId: string) {
    await connectToDatabase();
    return PassengerModel.countDocuments({ seatId });
  },
};
