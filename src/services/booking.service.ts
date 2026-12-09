import { Types } from "mongoose";
import {
  BOOKING_STATUSES,
  FINAL_BOOKING_STATUSES,
} from "@/constants/booking-status";
import { PERMISSIONS } from "@/config/permissions.config";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  NotImplementedError,
  ServiceUnavailableError,
  ValidationError,
} from "@/lib/api-error";
import { hasPermission } from "@/lib/permissions";
import type { CurrentUser } from "@/lib/session";
import { bookingRepository } from "@/repositories/booking.repository";
import { coachRepository } from "@/repositories/coach.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import { generateBookingReference } from "@/utils/booking-reference";
import { parseDateKey, startOfJourneyDay } from "@/utils/date-time";
import type { BookingListQuery, CancelBookingInput, CreateBookingInput } from "@/validations/booking.schema";

const HOLD_DURATION_MINUTES = 10;

async function calculateFare(distanceKm: number, passengerCount: number): Promise<number> {
  const fareRule = await bookingRepository.findActiveFareRule();
  if (!fareRule) {
    throw new ServiceUnavailableError(
      "Fare rules are not configured yet. Add a fare rule before accepting bookings.",
    );
  }

  const base = Math.max(fareRule.minimumFare ?? 0, fareRule.baseRatePerKm * distanceKm);
  const withReservation = base + (fareRule.reservationCharge ?? 0);
  const withVat = withReservation * (1 + (fareRule.vatPercent ?? 0) / 100);

  return Math.round(withVat) * passengerCount;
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

    const coaches = await coachRepository.listByTrain(String(schedule.trainId));
    const seatChoices: { seatId: Types.ObjectId; seatNumber: string }[] = [];
    for (const coach of coaches) {
      const seats = await seatRepository.listByCoach(String(coach._id));
      for (const seat of seats) {
        seatChoices.push({ seatId: seat._id, seatNumber: seat.seatNumber });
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
    const totalAmount = await calculateFare(distanceKm, input.passengers.length);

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
    return bookingRepository.list({
      page: query.page,
      limit: query.limit,
      status: query.status,
      userId: query.all && canReadAll ? undefined : user.id,
    });
  },

  async getById(user: CurrentUser, id: string) {
    const booking = await bookingRepository.findById(id);
    if (!booking) throw new NotFoundError("Booking");

    if (booking.userId !== user.id && !hasPermission(user.role, PERMISSIONS.BOOKING_READ_ALL)) {
      throw new ForbiddenError("You cannot access this booking");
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

    const reservationIds = booking.seatReservationIds.map(String);
    const reservations = await bookingRepository.findSeatReservationsByIds(reservationIds);
    if (reservations.length > 0) {
      await bookingRepository.releaseInventorySeats(
        String(reservations[0].journeyInventoryId),
        reservations.length,
      );
      await bookingRepository.deleteSeatReservationsByIds(reservationIds);
    }

    return bookingRepository.updateById(id, {
      $set: {
        status: BOOKING_STATUSES.CANCELLED,
        cancelledAt: new Date(),
        cancellationReason: input.reason,
      },
    });
  },

  /**
   * Releases expired PENDING bookings. Intended to be called by a cron job
   * (`TODO`: wire this to a scheduled job or `after()` hook).
   */
  async expirePendingBookings() {
    const expired = await bookingRepository.findExpiredPending();
    let released = 0;

    for (const booking of expired) {
      const reservationIds = booking.seatReservationIds.map(String);
      const reservations = await bookingRepository.findSeatReservationsByIds(reservationIds);
      if (reservations.length > 0) {
        await bookingRepository.releaseInventorySeats(
          String(reservations[0].journeyInventoryId),
          reservations.length,
        );
        await bookingRepository.deleteSeatReservationsByIds(reservationIds);
      }
      await bookingRepository.updateById(String(booking._id), {
        $set: { status: BOOKING_STATUSES.EXPIRED },
      });
      released += 1;
    }

    return { released };
  },
};
