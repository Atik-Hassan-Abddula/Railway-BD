import { Types } from "mongoose";
import {
  BOOKING_STATUSES,
  FINAL_BOOKING_STATUSES,
} from "@/constants/booking-status";
import { PERMISSIONS } from "@/config/permissions.config";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  NotImplementedError,
  ServiceUnavailableError,
  ValidationError,
} from "@/lib/api-error";
import { logger } from "@/lib/logger";
import { hasPermission } from "@/lib/permissions";
import { getStationScopeIds, type CurrentUser } from "@/lib/session";
import { bookingRepository } from "@/repositories/booking.repository";
import { coachRepository } from "@/repositories/coach.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import { trainRepository } from "@/repositories/train.repository";
import { fareRuleService } from "@/services/fare-rule.service";
import { generateBookingReference } from "@/utils/booking-reference";
import { parseDateKey, startOfJourneyDay, toDateKey } from "@/utils/date-time";
import type { BookingListQuery, CancelBookingInput, CreateBookingInput } from "@/validations/booking.schema";

const HOLD_DURATION_MINUTES = 10;

interface ReservationLike {
  _id: unknown;
  journeyInventoryId: unknown;
  status?: string;
}

/**
 * Deletes HELD reservations and restores inventory by the number of rows
 * actually deleted. `deletedCount` makes this safe if another request has
 * already removed some of the rows (no double inventory release).
 */
async function releaseReservations(reservations: ReservationLike[]): Promise<number> {
  const byInventory = new Map<string, string[]>();

  for (const reservation of reservations) {
    if (reservation.status === "CONFIRMED") continue;
    const inventoryId = String(reservation.journeyInventoryId);
    const ids = byInventory.get(inventoryId) ?? [];
    ids.push(String(reservation._id));
    byInventory.set(inventoryId, ids);
  }

  let released = 0;
  for (const [inventoryId, ids] of byInventory) {
    // Atomic HELD-only delete: a reservation confirmed concurrently is kept,
    // and inventory is restored only for rows actually deleted.
    const result = await bookingRepository.deleteHeldSeatReservationsByIds(ids);
    if (result.deletedCount > 0) {
      await bookingRepository.releaseInventorySeats(inventoryId, result.deletedCount);
      released += result.deletedCount;
    }
  }
  return released;
}

/**
 * Removes expired HELD reservations and restores inventory.
 * Seats that belong to an already-confirmed booking are promoted to
 * CONFIRMED instead of being released. When `inventoryId` is omitted the
 * sweep runs globally (bounded per call).
 */
async function sweepExpiredHolds(inventoryId?: string): Promise<number> {
  const expired = await bookingRepository.findExpiredHeldReservations(inventoryId);
  if (expired.length === 0) return 0;

  const confirmedReservationIds: string[] = [];
  const releasable: typeof expired = [];

  for (const reservation of expired) {
    if (reservation.bookingId) {
      const booking = await bookingRepository.findById(String(reservation.bookingId));
      if (booking && (booking.status === "CONFIRMED" || booking.status === "COMPLETED")) {
        confirmedReservationIds.push(String(reservation._id));
        continue;
      }
    }
    releasable.push(reservation);
  }

  if (confirmedReservationIds.length > 0) {
    // The booking is already confirmed, so its seats are sold even if the
    // hold expiry passed. Expiry-aware confirmation is for the payment path.
    await bookingRepository.confirmSeatReservationsForConfirmedBooking(
      confirmedReservationIds,
    );
  }

  return releaseReservations(releasable);
}

export const bookingService = {
  /**
   * Starter booking flow: validates the journey, holds real seats from the
   * journey inventory and creates a PENDING booking.
   *
   * TODO: move seat assignment/booking into a MongoDB transaction once the
   * deployment supports replica sets, and add cancellation/refund automation.
   */
  async create(user: CurrentUser, input: CreateBookingInput) {
    const schedule = await scheduleRepository.findById(input.scheduleId);
    if (!schedule) throw new NotFoundError("Schedule");

    if (schedule.status === "CANCELLED") {
      throw new ValidationError("This schedule is cancelled");
    }
    if (schedule.departureAt.getTime() <= Date.now()) {
      throw new ValidationError("This schedule has already departed");
    }

    // A booking belongs to the schedule's actual departure day, not an
    // arbitrary date chosen by the client.
    if (input.journeyDate !== toDateKey(schedule.departureAt)) {
      throw new ValidationError("Journey date must match the schedule departure date");
    }

    const route = await routeRepository.findById(String(schedule.routeId));
    if (!route) throw new NotFoundError("Route");

    const fromStop = route.stops.find((stop) => String(stop.stationId) === input.fromStationId);
    const toStop = route.stops.find((stop) => String(stop.stationId) === input.toStationId);
    if (!fromStop || !toStop) {
      throw new ValidationError("Boarding and destination stations must belong to the schedule route");
    }
    if (toStop.sequence <= fromStop.sequence) {
      throw new ValidationError("Destination station must come after the boarding station");
    }

    const journeyDate = startOfJourneyDay(parseDateKey(input.journeyDate));
    if (journeyDate.getTime() < startOfJourneyDay(new Date()).getTime()) {
      throw new ValidationError("Journey date cannot be in the past");
    }

    const inventory = await bookingRepository.findInventory(input.scheduleId, journeyDate);
    if (!inventory) {
      throw new ServiceUnavailableError("Seat inventory is not available for this journey yet");
    }

    // Restore inventory from abandoned holds before selecting seats.
    await sweepExpiredHolds(String(inventory._id));

    const coaches = await coachRepository.listByTrain(String(schedule.trainId));
    const seatChoices: { seatId: Types.ObjectId; seatNumber: string; coachType: string }[] = [];
    for (const coach of coaches) {
      const seats = await seatRepository.listByCoach(String(coach._id));
      for (const seat of seats) {
        seatChoices.push({
          seatId: seat._id,
          seatNumber: seat.seatNumber,
          coachType: coach.coachType,
        });
      }
    }
    if (seatChoices.length === 0) {
      throw new ServiceUnavailableError("No seats are configured for this train");
    }

    const reservedSeatIds = new Set(await bookingRepository.listReservedSeatIds(String(inventory._id)));
    const availableSeats = seatChoices.filter((seat) => !reservedSeatIds.has(String(seat.seatId)));
    if (availableSeats.length < input.passengers.length) {
      throw new ConflictError("Not enough seats available for this journey");
    }
    const selectedSeats = availableSeats.slice(0, input.passengers.length);

    const distanceKm = Math.abs(toStop.distanceKm - fromStop.distanceKm);
    const train = await trainRepository.findById(String(schedule.trainId));
    const coachTypes = new Set(selectedSeats.map((seat) => seat.coachType));
    const fare = await fareRuleService.calculateFare({
      distanceKm,
      passengerCount: input.passengers.length,
      trainType: train?.trainType,
      coachType: coachTypes.size === 1 ? [...coachTypes][0] : undefined,
      fareMultiplier: schedule.fareMultiplier,
    });
    const totalAmount = fare.totalAmount;

    const seatsReserved = await bookingRepository.reserveInventorySeats(
      String(inventory._id),
      input.passengers.length,
    );
    if (!seatsReserved) throw new ConflictError("Seats are no longer available for this journey");

    const expiresAt = new Date(Date.now() + HOLD_DURATION_MINUTES * 60_000);
    const createdReservationIds: string[] = [];
    const createdPassengerIds: string[] = [];
    let createdBookingId: string | null = null;

    try {
      const booking = await bookingRepository.create({
        reference: generateBookingReference(),
        userId: user.id,
        scheduleId: new Types.ObjectId(input.scheduleId),
        journeyDate,
        fromStationId: new Types.ObjectId(input.fromStationId),
        toStationId: new Types.ObjectId(input.toStationId),
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail,
        totalAmount,
        status: BOOKING_STATUSES.PENDING,
        paymentStatus: "PENDING",
        expiresAt,
      });
      createdBookingId = String(booking._id);

      const passengers = await bookingRepository.createPassengers(
        input.passengers.map((passenger, index) => ({
          bookingId: booking._id,
          userId: user.id,
          name: passenger.name,
          age: passenger.age,
          gender: passenger.gender,
          passengerType: passenger.passengerType ?? "ADULT",
          idType: passenger.idType ?? "NONE",
          idNumber: passenger.idNumber,
          seatId: selectedSeats[index].seatId,
          seatNumber: selectedSeats[index].seatNumber,
        })),
      );
      createdPassengerIds.push(...passengers.map((passenger) => String(passenger._id)));

      const reservations = await bookingRepository.createSeatReservations(
        selectedSeats.map((seat, index) => ({
          journeyInventoryId: inventory._id,
          seatId: seat.seatId,
          bookingId: booking._id,
          passengerId: passengers[index]._id,
          status: "HELD",
          expiresAt,
        })),
      );
      createdReservationIds.push(...reservations.map((reservation) => String(reservation._id)));

      return await bookingRepository.updateById(createdBookingId, {
        $set: {
          passengerIds: passengers.map((passenger) => passenger._id),
          seatReservationIds: reservations.map((reservation) => reservation._id),
        },
      });
    } catch (error) {
      // Best-effort compensation (standalone MongoDB has no transactions).
      if (createdReservationIds.length > 0) {
        await bookingRepository.deleteSeatReservationsByIds(createdReservationIds);
      }
      if (createdPassengerIds.length > 0) {
        await bookingRepository.deletePassengersByIds(createdPassengerIds);
      }
      if (createdBookingId) {
        await bookingRepository.deleteById(createdBookingId);
      }
      await bookingRepository.releaseInventorySeats(String(inventory._id), input.passengers.length);

      if (error instanceof Error && "code" in error && (error as { code?: unknown }).code === 11000) {
        throw new ConflictError("One or more selected seats were taken. Please try again.");
      }
      throw error;
    }
  },

  async list(user: CurrentUser, query: BookingListQuery) {
    const canReadAll = hasPermission(user.role, PERMISSIONS.BOOKING_READ_ALL);
    const stationScope = await getStationScopeIds(user);
    const filterByStation = Boolean(query.all && canReadAll && stationScope !== null);

    return bookingRepository.list({
      page: query.page,
      limit: query.limit,
      status: query.status,
      userId: query.all && canReadAll ? undefined : user.id,
      stationIds: filterByStation ? (stationScope ?? []) : undefined,
    });
  },

  async getById(user: CurrentUser, id: string) {
    const booking = await bookingRepository.findById(id);
    if (!booking) throw new NotFoundError("Booking");

    if (booking.userId !== user.id) {
      if (!hasPermission(user.role, PERMISSIONS.BOOKING_READ_ALL)) {
        throw new ForbiddenError("You cannot access this booking");
      }

      const stationScope = await getStationScopeIds(user);
      if (stationScope !== null) {
        const bookingStationIds = [
          String(booking.fromStationId),
          String(booking.toStationId),
        ];
        if (!bookingStationIds.some((stationId) => stationScope.includes(stationId))) {
          throw new ForbiddenError("This booking is not associated with your stations");
        }
      }
    }

    return booking;
  },

  async cancel(user: CurrentUser, id: string, input: CancelBookingInput) {
    const booking = await bookingRepository.findById(id);
    if (!booking) throw new NotFoundError("Booking");

    if (booking.userId !== user.id && !hasPermission(user.role, PERMISSIONS.BOOKING_MANAGE)) {
      throw new ForbiddenError("You cannot cancel this booking");
    }
    if (FINAL_BOOKING_STATUSES.includes(booking.status as (typeof FINAL_BOOKING_STATUSES)[number])) {
      return booking;
    }
    if (booking.status === BOOKING_STATUSES.CONFIRMED || booking.paymentStatus === "PAID") {
      throw new NotImplementedError(
        "Paid bookings cannot be cancelled yet - the refund flow must be completed first",
      );
    }

    // Only one request can win the PENDING -> CANCELLED transition.
    const claimed = await bookingRepository.transitionStatus(
      id,
      [BOOKING_STATUSES.PENDING],
      {
        $set: {
          status: BOOKING_STATUSES.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: input.reason,
        },
      },
    );

    if (!claimed) {
      const current = await bookingRepository.findById(id);
      if (
        current &&
        FINAL_BOOKING_STATUSES.includes(current.status as (typeof FINAL_BOOKING_STATUSES)[number])
      ) {
        return current;
      }
      throw new ConflictError("Booking could not be cancelled in its current state");
    }

    try {
      const reservations = await bookingRepository.findSeatReservationsByIds(
        claimed.seatReservationIds.map(String),
      );
      await releaseReservations(reservations);
    } catch (error) {
      // The booking is already cancelled; inventory reconciliation is needed.
      logger.error("Failed to release seats for a cancelled booking", error, {
        bookingId: id,
      });
    }

    return claimed;
  },

  /**
   * Releases expired PENDING bookings and their seat holds.
   * Safe to run concurrently: each booking is claimed atomically.
   *
   * `TODO`: wire this to a scheduled job (cron / hosting scheduler). It is
   * also invoked lazily by the hold cleanup during booking creation.
   */
  async expirePendingBookings() {
    const expiredBookings = await bookingRepository.findExpiredPending();
    let expired = 0;
    let releasedSeats = 0;

    for (const booking of expiredBookings) {
      const claimed = await bookingRepository.transitionStatus(
        String(booking._id),
        [BOOKING_STATUSES.PENDING],
        { $set: { status: BOOKING_STATUSES.EXPIRED } },
      );
      if (!claimed) continue;
      expired += 1;

      try {
        const reservations = await bookingRepository.findSeatReservationsByIds(
          claimed.seatReservationIds.map(String),
        );
        releasedSeats += await releaseReservations(reservations);
      } catch (error) {
        logger.error("Failed to release seats for an expired booking", error, {
          bookingId: String(booking._id),
        });
      }
    }

    return { expired, releasedSeats };
  },

  /**
   * Releases expired seat holds that were not covered by a booking state
   * change (e.g. a process crashed after holding seats). Idempotent and safe
   * to run concurrently because inventory is restored from `deletedCount`.
   */
  async cleanupExpiredHolds() {
    return sweepExpiredHolds();
  },
};
