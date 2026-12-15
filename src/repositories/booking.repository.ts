import type { QueryFilter, UpdateQuery } from "mongoose";
import { BOOKING_STATUSES } from "@/constants/booking-status";
import { connectToDatabase } from "@/lib/mongodb";
import {
  BookingModel,
  type Booking,
  type BookingFareSnapshot,
} from "@/models/booking.model";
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
  async create(
    data: Omit<Partial<Booking>, "fareSnapshot"> & {
      fareSnapshot?: BookingFareSnapshot[];
    },
  ) {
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

  async findByCreationOperationId(operationId: string) {
    await connectToDatabase();
    return BookingModel.findOne({ creationOperationId: operationId }).lean();
  },

  /** Used to replay a booking created with the same Idempotency-Key. */
  async findByUserIdempotencyKey(userId: string, idempotencyKey: string) {
    await connectToDatabase();
    return BookingModel.findOne({ userId, idempotencyKey }).lean();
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

  /**
   * Commits a creation only while it is still unclaimed. A recovery that
   * claimed the operation first makes this fail, so the request can never
   * resurrect a booking that recovery is dismantling.
   */
  async completeBookingCreation(id: string, update: UpdateQuery<Booking>) {
    await connectToDatabase();
    return BookingModel.findOneAndUpdate(
      { _id: id, creationState: "HOLDING", status: BOOKING_STATUSES.PENDING },
      update,
      { new: true, runValidators: true },
    ).lean();
  },

  /**
   * Removes a booking only while its creation is still incomplete, so
   * recovery can never delete a booking that just committed or was paid.
   */
  async deleteIncompleteById(id: string) {
    await connectToDatabase();
    return BookingModel.findOneAndDelete({
      _id: id,
      creationState: { $in: ["HOLDING", "RECOVERING"] },
      status: {
        $nin: [
          BOOKING_STATUSES.CONFIRMED,
          BOOKING_STATUSES.COMPLETED,
          BOOKING_STATUSES.PAYMENT_REVIEW,
        ],
      },
    }).lean();
  },

  /** Claim an interrupted creation for recovery (fences the original request). */
  async claimIncompleteForRecovery(id: string) {
    await connectToDatabase();
    return BookingModel.findOneAndUpdate(
      {
        _id: id,
        creationState: { $in: ["HOLDING", "RECOVERING"] },
        status: {
          $nin: [
            BOOKING_STATUSES.CONFIRMED,
            BOOKING_STATUSES.COMPLETED,
            BOOKING_STATUSES.PAYMENT_REVIEW,
          ],
        },
      },
      { $set: { creationState: "RECOVERING" } },
      { new: true },
    ).lean();
  },

  /** Recovery-claimed bookings left behind by a crashed recovery run. */
  async findStaleRecoveringBookings(cutoff: Date) {
    await connectToDatabase();
    return BookingModel.find({
      creationState: "RECOVERING",
      updatedAt: { $lte: cutoff },
    })
      .limit(100)
      .lean();
  },

  /** Cleanup used by the creating request itself; never touches recovered rows. */
  async deleteHoldingById(id: string) {
    await connectToDatabase();
    return BookingModel.findOneAndDelete({
      _id: id,
      creationState: "HOLDING",
      status: BOOKING_STATUSES.PENDING,
    }).lean();
  },

  async findExpiredPending(now: Date = new Date()) {
    await connectToDatabase();
    return BookingModel.find({ status: "PENDING", expiresAt: { $lte: now } }).lean();
  },

  /**
   * Atomically claims an expired booking. The expiry condition is part of the
   * update filter, not just the preceding read, so a concurrent confirmation
   * or a second expiry worker can never both win.
   */
  async claimForExpiry(id: string, now: Date = new Date()) {
    await connectToDatabase();
    return BookingModel.findOneAndUpdate(
      {
        _id: id,
        status: "PENDING",
        expiresAt: { $lte: now },
        creationState: { $nin: ["HOLDING", "RECOVERING"] },
      },
      { $set: { status: "EXPIRED", expiredAt: now } },
      { new: true, runValidators: true },
    ).lean();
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

  async deletePassengersByBookingId(bookingId: string) {
    await connectToDatabase();
    return PassengerModel.deleteMany({ bookingId });
  },

  // --- Journey inventory & seat holds --------------------------------------

  async findInventory(scheduleId: string, journeyDate: Date) {
    await connectToDatabase();
    return JourneyInventoryModel.findOne({ scheduleId, journeyDate }).lean();
  },

  /**
   * Atomically reserves inventory seats and records a durable hold marker.
   *
   * The decrement and the marker push happen in one document update, so a
   * crash can never leave a decrement without evidence: recovery reads the
   * marker. `operationId` is unique per booking creation, and the `$ne`
   * guard makes a retried reserve a no-op instead of a second decrement.
   */
  async reserveInventorySeats(
    inventoryId: string,
    count: number,
    operationId: string,
    now: Date = new Date(),
  ): Promise<boolean> {
    await connectToDatabase();
    const result = await JourneyInventoryModel.updateOne(
      {
        _id: inventoryId,
        status: "OPEN",
        availableSeats: { $gte: count },
        "pendingHolds.operationId": { $ne: operationId },
      },
      {
        $inc: { availableSeats: -count },
        $push: {
          pendingHolds: { operationId, count, createdAt: now },
        },
      },
    );
    return result.modifiedCount === 1;
  },

  /**
   * Restores the inventory decrement of an interrupted operation exactly
   * once: the conditional pull guarantees only the request that removes the
   * marker increments the counter.
   */
  async releasePendingHold(
    inventoryId: string,
    operationId: string,
  ): Promise<boolean> {
    await connectToDatabase();
    const marker = await JourneyInventoryModel.findOne(
      { _id: inventoryId, "pendingHolds.operationId": operationId },
      { "pendingHolds.$": 1 },
    ).lean();
    const count = marker?.pendingHolds?.[0]?.count;
    if (!count) return false;

    const result = await JourneyInventoryModel.updateOne(
      { _id: inventoryId, "pendingHolds.operationId": operationId },
      {
        $inc: { availableSeats: count },
        $pull: { pendingHolds: { operationId } },
      },
    );
    return result.modifiedCount === 1;
  },

  /** Keeps the decrement but drops the marker once the booking is durable. */
  async finalizePendingHold(inventoryId: string, operationId: string) {
    await connectToDatabase();
    return JourneyInventoryModel.updateOne(
      { _id: inventoryId, "pendingHolds.operationId": operationId },
      { $pull: { pendingHolds: { operationId } } },
    );
  },

  /** Inventory documents that still carry holds older than `cutoff`. */
  async findStalePendingHolds(cutoff: Date) {
    await connectToDatabase();
    const inventories = await JourneyInventoryModel.find(
      { "pendingHolds.createdAt": { $lte: cutoff } },
      { pendingHolds: 1 },
    ).lean();

    return inventories.flatMap((inventory) =>
      (inventory.pendingHolds ?? [])
        .filter((hold) => hold.createdAt.getTime() <= cutoff.getTime())
        .map((hold) => ({
          inventoryId: String(inventory._id),
          operationId: hold.operationId,
          count: hold.count,
          createdAt: hold.createdAt,
        })),
    );
  },

  async releaseInventorySeats(inventoryId: string, count: number) {
    await connectToDatabase();
    return JourneyInventoryModel.updateOne(
      { _id: inventoryId },
      { $inc: { availableSeats: count } },
    );
  },

  /**
   * Seat-level occupancy for the public seat map. Expired HELD rows are
   * excluded so they read as available until the sweep removes them.
   */
  async listActiveSeatReservations(
    inventoryId: string,
    now: Date = new Date(),
  ): Promise<{ seatId: string; status: string }[]> {
    await connectToDatabase();
    const rows = await SeatReservationModel.find({
      journeyInventoryId: inventoryId,
      $or: [
        { status: "CONFIRMED" },
        { status: "HELD", expiresAt: { $gt: now } },
      ],
    })
      .select("seatId status")
      .lean();
    return rows.map((row) => ({ seatId: String(row.seatId), status: row.status }));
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

  /** Includes partially inserted rows that never reached booking.seatReservationIds. */
  async findSeatReservationsByBookingId(bookingId: string) {
    await connectToDatabase();
    return SeatReservationModel.find({ bookingId }).lean();
  },

  /** Finds every row of one creation operation, even after its booking is gone. */
  async findSeatReservationsByOperationId(operationId: string) {
    await connectToDatabase();
    return SeatReservationModel.find({ operationId }).lean();
  },

  async deleteSeatReservationsByIds(ids: string[]) {
    await connectToDatabase();
    return SeatReservationModel.deleteMany({ _id: { $in: ids } });
  },

  /**
   * Compensation for a partially inserted reservation batch: removes every
   * reservation owned by the failed booking, including rows inserted before a
   * duplicate-key error aborted an ordered insert.
   */
  async deleteSeatReservationsByBookingId(bookingId: string) {
    await connectToDatabase();
    return SeatReservationModel.deleteMany({ bookingId });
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

  /** HELD-only cleanup of an interrupted creation; never removes CONFIRMED rows. */
  async deleteHeldSeatReservationsByBookingId(bookingId: string) {
    await connectToDatabase();
    return SeatReservationModel.deleteMany({ bookingId, status: "HELD" });
  },

  async deleteHeldSeatReservationsByOperationId(operationId: string) {
    await connectToDatabase();
    return SeatReservationModel.deleteMany({ operationId, status: "HELD" });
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

  async countByUserId(userId: string) {
    await connectToDatabase();
    return BookingModel.countDocuments({ userId });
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
