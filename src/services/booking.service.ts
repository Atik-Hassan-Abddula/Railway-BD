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
import { paymentRepository } from "@/repositories/payment.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { seatRepository } from "@/repositories/seat.repository";
import { stationRepository } from "@/repositories/station.repository";
import { trainRepository } from "@/repositories/train.repository";
import { fareRuleService } from "@/services/fare-rule.service";
import { generateBookingReference } from "@/utils/booking-reference";
import { bookingRequestFingerprint } from "@/utils/booking-fingerprint";
import { parseDateKey, startOfJourneyDay, toDateKey } from "@/utils/date-time";
import type { BookingListQuery, CancelBookingInput, CreateBookingInput } from "@/validations/booking.schema";

const HOLD_DURATION_MINUTES = 10;
/**
 * How long an inventory hold marker may stay un-finalized before recovery
 * treats its creation as abandoned. It must be comfortably longer than a
 * request; the booking hold itself expires after 10 minutes.
 */
const HOLD_OPERATION_LEASE_MS = 2 * 60_000;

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
 * A PAID payment must never be silently paired with a released hold. If one
 * exists, park the booking for manual reconciliation and keep its seats.
 */
async function parkCapturedBookingForReview(
  bookingId: string,
  reason: string,
): Promise<boolean> {
  const paidPayment = await paymentRepository.findPaidByBookingId(bookingId);
  if (!paidPayment) return false;

  await paymentRepository
    .markReviewRequired(String(paidPayment._id), reason)
    .catch((error: unknown) => {
      logger.error("Failed to mark a captured payment for review", error, { bookingId });
    });
  await bookingRepository
    .transitionStatus(bookingId, [BOOKING_STATUSES.EXPIRED, BOOKING_STATUSES.CANCELLED], {
      $set: { status: BOOKING_STATUSES.PAYMENT_REVIEW },
    })
    .catch((error: unknown) => {
      logger.error("Failed to park a captured booking for review", error, { bookingId });
    });
  return true;
}

/**
 * Removes expired HELD reservations and restores inventory.
 *
 * A reservation is released only when its booking was atomically claimed for
 * expiry by this sweep (or is already final). This closes the read-then-delete
 * race: a booking confirmed concurrently can no longer be claimed, and a
 * successfully confirmed booking can never have its seats released here.
 * Seats of an already-confirmed booking are promoted to CONFIRMED instead.
 *
 * When `inventoryId` is omitted the sweep runs globally (bounded per call).
 */
async function sweepExpiredHolds(
  inventoryId?: string,
  now: Date = new Date(),
): Promise<number> {
  const expired = await bookingRepository.findExpiredHeldReservations(inventoryId, now);
  if (expired.length === 0) return 0;

  const confirmedReservationIds: string[] = [];
  const releasable: typeof expired = [];
  const decisionByBooking = new Map<string, "release" | "promote" | "skip">();

  for (const reservation of expired) {
    if (!reservation.bookingId) {
      releasable.push(reservation);
      continue;
    }

    const bookingId = String(reservation.bookingId);
    let decision = decisionByBooking.get(bookingId);

    if (!decision) {
      const booking = await bookingRepository.findById(bookingId);
      if (!booking) {
        decision = "release";
      } else if (
        booking.status === BOOKING_STATUSES.CONFIRMED ||
        booking.status === BOOKING_STATUSES.COMPLETED
      ) {
        decision = "promote";
      } else if (
        booking.status === BOOKING_STATUSES.PAYMENT_REVIEW ||
        // An interrupted creation is owned by recoverInterruptedBookings;
        // expiring its rows here would double-restore inventory.
        booking.creationState === "HOLDING" ||
        booking.creationState === "RECOVERING"
      ) {
        decision = "skip";
      } else if (booking.status === BOOKING_STATUSES.PENDING) {
        // The claim is the fence: payment confirmation needs PENDING too, so
        // exactly one of the two operations can win. The expiry condition is
        // part of the atomic filter.
        const claimed = await bookingRepository.claimForExpiry(bookingId, now);
        decision = !claimed
          ? "skip"
          : (await parkCapturedBookingForReview(
              bookingId,
              "Booking hold expired while a payment was captured",
            ))
            ? "skip"
            : "release";
      } else if (
        booking.status === BOOKING_STATUSES.EXPIRED ||
        booking.status === BOOKING_STATUSES.CANCELLED
      ) {
        decision = (await parkCapturedBookingForReview(
          bookingId,
          "Booking ended while a payment was captured",
        ))
          ? "skip"
          : "release";
      } else {
        decision = "skip";
      }
      decisionByBooking.set(bookingId, decision);
    }

    if (decision === "promote") confirmedReservationIds.push(String(reservation._id));
    else if (decision === "release") releasable.push(reservation);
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

interface SeatChoice {
  seatId: Types.ObjectId;
  seatNumber: string;
  coachId: Types.ObjectId;
  coachCode: string;
  coachType: string;
  coachBaseFare?: number | null;
}

interface BookingDetailsSource {
  scheduleId: unknown;
  passengerIds?: unknown[] | null;
  seatReservationIds?: unknown[] | null;
}

interface SeatAssignment {
  passengerId: string | null;
  passengerName: string | null;
  seatId: string;
  seatNumber: string | null;
  coachId: string | null;
  coachCode: string | null;
  coachType: string | null;
  status: string;
}

interface BookingDetails {
  train: { _id: string; name: string; code: string; trainType: string | null } | null;
  route: { _id: string; name: string; code: string | null } | null;
  fromStation: { _id: string; name: string; code: string } | null;
  toStation: { _id: string; name: string; code: string } | null;
  journey: { departureAt: Date; arrivalAt: Date } | null;
  passengerCount: number;
  seatAssignments: SeatAssignment[];
}

function isDuplicateKeyError(
  error: unknown,
): error is {
  code: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
} {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function isIdempotencyDuplicate(error: unknown): boolean {
  if (!isDuplicateKeyError(error)) return false;
  const fields = { ...(error.keyPattern ?? {}), ...(error.keyValue ?? {}) };
  return "idempotencyKey" in fields;
}

/** A reused key must describe the same request; otherwise it is a conflict. */
function matchesIdempotentRequest(
  existing: {
    scheduleId: unknown;
    fromStationId: unknown;
    toStationId: unknown;
    journeyDate: Date;
    passengerIds?: unknown[] | null;
    idempotencyFingerprint?: string | null;
  },
  input: CreateBookingInput,
  fingerprint?: string,
): boolean {
  // Bookings created after fingerprinting was introduced are compared on the
  // complete canonical request.
  if (existing.idempotencyFingerprint) {
    return fingerprint !== undefined && existing.idempotencyFingerprint === fingerprint;
  }

  // Backward compatibility for bookings created before fingerprints existed:
  // keep the previous, narrower comparison instead of rejecting every replay.
  return (
    String(existing.scheduleId) === input.scheduleId &&
    String(existing.fromStationId) === input.fromStationId &&
    String(existing.toStationId) === input.toStationId &&
    toDateKey(existing.journeyDate) === input.journeyDate &&
    (existing.passengerIds?.length ?? 0) === input.passengers.length
  );
}

/**
 * Additive response details for the booking screen. Only this booking's own
 * passengers are read, and no identity documents or other personal fields are
 * included.
 */
async function buildBookingDetails<T extends BookingDetailsSource>(
  booking: T,
): Promise<T & BookingDetails> {
  const passengerIds = (booking.passengerIds ?? []).map(String);
  const reservationIds = (booking.seatReservationIds ?? []).map(String);

  const bookingSource = booking as T & {
    fromStationId?: unknown;
    toStationId?: unknown;
  };
  const [passengers, reservations, schedule, fromStation, toStation] = await Promise.all([
    bookingRepository.findPassengersByIds(passengerIds),
    bookingRepository.findSeatReservationsByIds(reservationIds),
    scheduleRepository.findById(String(booking.scheduleId)),
    bookingSource.fromStationId
      ? stationRepository.findById(String(bookingSource.fromStationId))
      : Promise.resolve(null),
    bookingSource.toStationId
      ? stationRepository.findById(String(bookingSource.toStationId))
      : Promise.resolve(null),
  ]);

  const [train, route, seats] = await Promise.all([
    schedule ? trainRepository.findById(String(schedule.trainId)) : Promise.resolve(null),
    schedule ? routeRepository.findById(String(schedule.routeId)) : Promise.resolve(null),
    seatRepository.findByIds(reservations.map((reservation) => String(reservation.seatId))),
  ]);

  const coaches = await coachRepository.findByIds([
    ...new Set(seats.map((seat) => String(seat.coachId))),
  ]);
  const passengerById = new Map(passengers.map((passenger) => [String(passenger._id), passenger]));
  const seatById = new Map(seats.map((seat) => [String(seat._id), seat]));
  const coachById = new Map(coaches.map((coach) => [String(coach._id), coach]));

  const seatAssignments: SeatAssignment[] = reservations.map((reservation) => {
    const seat = seatById.get(String(reservation.seatId));
    const coach = seat ? coachById.get(String(seat.coachId)) : undefined;
    const passenger = reservation.passengerId
      ? passengerById.get(String(reservation.passengerId))
      : undefined;

    return {
      passengerId: reservation.passengerId ? String(reservation.passengerId) : null,
      passengerName: passenger?.name ?? null,
      seatId: String(reservation.seatId),
      seatNumber: seat?.seatNumber ?? passenger?.seatNumber ?? null,
      coachId: seat ? String(seat.coachId) : null,
      coachCode: coach?.code ?? null,
      coachType: coach?.coachType ?? null,
      status: reservation.status ?? "HELD",
    };
  });

  return {
    ...booking,
    train: train
      ? {
          _id: String(train._id),
          name: train.name,
          code: train.code,
          trainType: train.trainType ?? null,
        }
      : null,
    route: route
      ? { _id: String(route._id), name: route.name, code: route.code ?? null }
      : null,
    fromStation: fromStation
      ? { _id: String(fromStation._id), name: fromStation.name, code: fromStation.code }
      : null,
    toStation: toStation
      ? { _id: String(toStation._id), name: toStation.name, code: toStation.code }
      : null,
    journey: schedule
      ? { departureAt: schedule.departureAt, arrivalAt: schedule.arrivalAt }
      : null,
    passengerCount: passengerIds.length,
    seatAssignments,
  };
}

async function enrichBooking<T extends BookingDetailsSource>(
  booking: T,
): Promise<T & BookingDetails> {
  try {
    return await buildBookingDetails(booking);
  } catch (error) {
    // The booking itself is valid; never fail the response on enrichment.
    logger.error("Failed to assemble booking response details", error);
    return {
      ...booking,
      train: null,
      route: null,
      fromStation: null,
      toStation: null,
      journey: null,
      passengerCount: (booking.passengerIds ?? []).length,
      seatAssignments: [],
    };
  }
}

/**
 * Resolves the seats for a booking. With explicit selection every seat must
 * exist on this train, be active (the caller only loaded active coaches and
 * seats), be unique and be free for this journey. Without it, the historical
 * first-available allocation is preserved.
 */
function resolveSelectedSeats(
  seatChoices: SeatChoice[],
  reservedSeatIds: Set<string>,
  input: CreateBookingInput,
): SeatChoice[] {
  if (!input.selectedSeatIds) {
    const available = seatChoices.filter(
      (seat) => !reservedSeatIds.has(String(seat.seatId)),
    );
    if (available.length < input.passengers.length) {
      throw new ConflictError("Not enough seats available for this journey");
    }
    return available.slice(0, input.passengers.length);
  }

  if (new Set(input.selectedSeatIds).size !== input.selectedSeatIds.length) {
    throw new ValidationError("Selected seats must be unique");
  }
  if (input.selectedSeatIds.length !== input.passengers.length) {
    throw new ValidationError("Select exactly one seat per passenger");
  }

  const choiceById = new Map(seatChoices.map((seat) => [String(seat.seatId), seat]));
  const selected: SeatChoice[] = [];

  for (const seatId of input.selectedSeatIds) {
    const choice = choiceById.get(seatId);
    if (!choice) {
      throw new ValidationError(
        "One or more selected seats are not available on this train",
      );
    }
    if (reservedSeatIds.has(seatId)) {
      throw new ConflictError(
        "One or more selected seats are already reserved for this journey",
      );
    }
    selected.push(choice);
  }

  return selected;
}

export const bookingService = {
  /**
   * Starter booking flow: validates the journey, holds real seats from the
   * journey inventory and creates a PENDING booking.
   *
   * TODO: move seat assignment/booking into a MongoDB transaction once the
   * deployment supports replica sets, and add cancellation/refund automation.
   */
  async create(
    user: CurrentUser,
    input: CreateBookingInput,
    options: { idempotencyKey?: string } = {},
  ) {
    const { idempotencyKey } = options;
    const fingerprint = idempotencyKey ? bookingRequestFingerprint(input) : undefined;

    if (idempotencyKey) {
      const existing = await bookingRepository.findByUserIdempotencyKey(
        user.id,
        idempotencyKey,
      );
      if (existing) {
        if (!matchesIdempotentRequest(existing, input, fingerprint)) {
          throw new ConflictError(
            "This Idempotency-Key was already used for a different booking request",
          );
        }
        return enrichBooking(existing);
      }
    }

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
    const seatChoices: SeatChoice[] = [];
    for (const coach of coaches) {
      const seats = await seatRepository.listByCoach(String(coach._id));
      for (const seat of seats) {
        seatChoices.push({
          seatId: seat._id,
          seatNumber: seat.seatNumber,
          coachId: coach._id,
          coachCode: coach.code,
          coachType: coach.coachType,
          coachBaseFare: coach.baseFare ?? null,
        });
      }
    }
    if (seatChoices.length === 0) {
      throw new ServiceUnavailableError("No seats are configured for this train");
    }

    const reservedSeatIds = new Set(
      await bookingRepository.listReservedSeatIds(String(inventory._id)),
    );
    const selectedSeats = resolveSelectedSeats(seatChoices, reservedSeatIds, input);

    const distanceKm = Math.abs(toStop.distanceKm - fromStop.distanceKm);
    const train = await trainRepository.findById(String(schedule.trainId));

    // Price each selected seat against its own coach. The client never
    // supplies a price, and mixed classes are no longer collapsed into one
    // fare lookup.
    const fareLines = [];
    for (const seat of selectedSeats) {
      const fare = await fareRuleService.calculateFare({
        distanceKm,
        passengerCount: 1,
        trainType: train?.trainType,
        coachType: seat.coachType,
        coachBaseFare: seat.coachBaseFare,
        fareMultiplier: schedule.fareMultiplier,
      });
      fareLines.push({ seat, fare });
    }
    const totalAmount = fareLines.reduce(
      (sum, line) => sum + line.fare.perPassenger,
      0,
    );
    const fareCalculatedAt = new Date();
    const fareSnapshot = fareLines.map(({ seat, fare }) => ({
      seatId: seat.seatId,
      coachId: seat.coachId,
      coachCode: seat.coachCode,
      coachType: seat.coachType,
      baseAmount: fare.baseAmount,
      reservationCharge: fare.reservationCharge,
      vatPercent: fare.vatPercent,
      multiplier: fare.multiplier,
      perSeatAmount: fare.perPassenger,
      fareRuleId: fare.fareRuleId,
      fareSource: fare.fareSource,
      calculatedAt: fareCalculatedAt,
    }));

    // The marker is written atomically with the decrement, so a crash can
    // never leave a decrement without a durable record to recover from.
    const operationId = new Types.ObjectId().toString();
    const seatsReserved = await bookingRepository.reserveInventorySeats(
      String(inventory._id),
      input.passengers.length,
      operationId,
    );
    if (!seatsReserved) throw new ConflictError("Seats are no longer available for this journey");

    const expiresAt = new Date(Date.now() + HOLD_DURATION_MINUTES * 60_000);
    let createdBookingId: string | null = null;
    let creationCommitted = false;

    try {
      const booking = await bookingRepository.create({
        reference: generateBookingReference(),
        userId: user.id,
        ...(idempotencyKey
          ? { idempotencyKey, idempotencyFingerprint: fingerprint }
          : {}),
        creationOperationId: operationId,
        creationState: "HOLDING",
        scheduleId: new Types.ObjectId(input.scheduleId),
        journeyDate,
        fromStationId: new Types.ObjectId(input.fromStationId),
        toStationId: new Types.ObjectId(input.toStationId),
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail,
        totalAmount,
        fareSnapshot,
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

      const reservations = await bookingRepository.createSeatReservations(
        selectedSeats.map((seat, index) => ({
          journeyInventoryId: inventory._id,
          seatId: seat.seatId,
          bookingId: booking._id,
          passengerId: passengers[index]._id,
          operationId,
          status: "HELD",
          expiresAt,
        })),
      );

      const updated = await bookingRepository.completeBookingCreation(
        createdBookingId,
        {
          $set: {
            passengerIds: passengers.map((passenger) => passenger._id),
            seatReservationIds: reservations.map((reservation) => reservation._id),
            creationState: "COMPLETE",
          },
        },
      );
      if (!updated) {
        throw new ConflictError(
          "Booking creation was interrupted for recovery; please retry",
        );
      }
      creationCommitted = true;

      // Keep the decrement, drop the marker. If this fails the marker stays
      // and recovery finalizes it later (the booking is already COMPLETE).
      await bookingRepository
        .finalizePendingHold(String(inventory._id), operationId)
        .catch((error: unknown) => {
          logger.error("Failed to finalize an inventory hold marker", error, {
            bookingId: createdBookingId,
            operationId,
          });
        });

      return await enrichBooking(updated);
    } catch (error) {
      // Once the booking ids are committed, never destroy the booking from a
      // late error; the marker recovery path finalizes it instead.
      if (creationCommitted) throw error;

      // Best-effort compensation (standalone MongoDB has no transactions).
      // The booking is deleted first, and only if this request still owns an
      // unclaimed creation. A recovery/payment that took it over keeps both
      // the booking and the inventory marker.
      if (createdBookingId) {
        const deleted = await bookingRepository
          .deleteHoldingById(createdBookingId)
          .catch((deleteError: unknown) => {
            logger.error("Failed to delete an incomplete booking", deleteError, {
              bookingId: createdBookingId,
            });
            return null;
          });

        if (deleted) {
          // Rows are keyed by operationId too, so recovery can clean up if
          // this process dies between the two deletes.
          await bookingRepository
            .deleteSeatReservationsByBookingId(createdBookingId)
            .catch((deleteError: unknown) => {
              logger.error("Failed to delete partial seat reservations", deleteError, {
                bookingId: createdBookingId,
              });
            });
          await bookingRepository
            .deletePassengersByBookingId(createdBookingId)
            .catch((deleteError: unknown) => {
              logger.error("Failed to delete partial passengers", deleteError, {
                bookingId: createdBookingId,
              });
            });
          await bookingRepository
            .releasePendingHold(String(inventory._id), operationId)
            .catch((releaseError: unknown) => {
              logger.error("Failed to restore an inventory hold marker", releaseError, {
                inventoryId: String(inventory._id),
                operationId,
              });
            });
        }
      } else {
        // The booking was never created, so the decrement is the only state.
        await bookingRepository
          .releasePendingHold(String(inventory._id), operationId)
          .catch((releaseError: unknown) => {
            logger.error("Failed to restore an inventory hold marker", releaseError, {
              inventoryId: String(inventory._id),
              operationId,
            });
          });
      }

      // A concurrent request with the same Idempotency-Key won the unique
      // index: return its booking instead of failing the retry.
      if (idempotencyKey && isIdempotencyDuplicate(error)) {
        const existing = await bookingRepository.findByUserIdempotencyKey(
          user.id,
          idempotencyKey,
        );
        if (existing) {
          if (!matchesIdempotentRequest(existing, input, fingerprint)) {
            throw new ConflictError(
              "This Idempotency-Key was already used for a different booking request",
            );
          }
          return enrichBooking(existing);
        }
      }
      if (isDuplicateKeyError(error)) {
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

  async getById(user: CurrentUser, id: string, options: { details?: boolean } = {}) {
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

    return options.details ? enrichBooking(booking) : booking;
  },

  async cancel(user: CurrentUser, id: string, input: CancelBookingInput) {
    const booking = await bookingRepository.findById(id);
    if (!booking) throw new NotFoundError("Booking");

    if (booking.userId !== user.id && !hasPermission(user.role, PERMISSIONS.BOOKING_MANAGE)) {
      throw new ForbiddenError("You cannot cancel this booking");
    }
    if (booking.creationState === "HOLDING") {
      throw new ConflictError("This booking is still being created; please retry shortly");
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
   *
   * Each booking is claimed with a conditional PENDING + expired transition.
   * Only the winner may release seats, and a captured payment parks the
   * booking for review instead of releasing its seats.
   */
  async expirePendingBookings(now: Date = new Date()) {
    const expiredBookings = await bookingRepository.findExpiredPending(now);
    let expired = 0;
    let releasedSeats = 0;
    let paymentReview = 0;

    for (const booking of expiredBookings) {
      // An interrupted creation is recovered from its inventory marker; it
      // must not be expired underneath the recovery process.
      if (
        booking.creationState === "HOLDING" ||
        booking.creationState === "RECOVERING"
      ) {
        continue;
      }

      const claimed = await bookingRepository.claimForExpiry(String(booking._id), now);
      if (!claimed) continue;
      expired += 1;

      const parked = await parkCapturedBookingForReview(
        String(booking._id),
        "Booking hold expired while a payment was captured",
      );
      if (parked) {
        paymentReview += 1;
        continue;
      }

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

    return { expired, releasedSeats, paymentReview };
  },

  /**
   * Releases expired seat holds that were not covered by a booking state
   * change (e.g. a process crashed after holding seats). Idempotent and safe
   * to run concurrently because inventory is restored from `deletedCount`.
   */
  async cleanupExpiredHolds(now: Date = new Date()) {
    return sweepExpiredHolds(undefined, now);
  },

  /**
   * Recovers booking creations that died between the atomic inventory
   * decrement and the durable reservation insert.
   *
   * The hold marker on JourneyInventory is the source of truth:
   * - a COMPLETE booking owns its decrement, so the marker is just dropped;
   * - an abandoned HOLDING booking has its partial HELD rows and passengers
   *   removed and its marker restored exactly once;
   * - a CONFIRMED row is never released.
   *
   * Idempotent: releasing the marker is a conditional pull, so repeated runs
   * cannot restore inventory twice.
   */
  async recoverInterruptedBookings(now: Date = new Date()) {
    const cutoff = new Date(now.getTime() - HOLD_OPERATION_LEASE_MS);
    const staleHolds = await bookingRepository.findStalePendingHolds(cutoff);

    let recoveredOperations = 0;
    let restoredSeats = 0;
    let finalizedOperations = 0;
    let reviewRequired = 0;

    for (const hold of staleHolds) {
      try {
        const booking = await bookingRepository.findByCreationOperationId(
          hold.operationId,
        );

        // The creation committed (or the passenger already paid): keep the
        // decrement and only remove the leftover marker.
        if (
          booking &&
          (booking.creationState === "COMPLETE" ||
            booking.status === BOOKING_STATUSES.CONFIRMED ||
            booking.status === BOOKING_STATUSES.COMPLETED)
        ) {
          const finalized = await bookingRepository.finalizePendingHold(
            hold.inventoryId,
            hold.operationId,
          );
          if (finalized.modifiedCount > 0) finalizedOperations += 1;
          continue;
        }

        // A captured payment owns this booking; never dismantle it.
        const paidPayment = booking
          ? await paymentRepository.findPaidByBookingId(String(booking._id))
          : null;
        if (
          booking &&
          (booking.status === BOOKING_STATUSES.PAYMENT_REVIEW || paidPayment)
        ) {
          await bookingRepository.finalizePendingHold(
            hold.inventoryId,
            hold.operationId,
          );
          if (booking.status !== BOOKING_STATUSES.PAYMENT_REVIEW) {
            await bookingRepository
              .transitionStatus(String(booking._id), [booking.status], {
                $set: { status: BOOKING_STATUSES.PAYMENT_REVIEW },
              })
              .catch(() => undefined);
          }
          reviewRequired += 1;
          continue;
        }

        // Fence the original request: it can no longer commit this booking.
        if (booking) {
          const claimed = await bookingRepository.claimIncompleteForRecovery(
            String(booking._id),
          );
          if (!claimed) {
            // It committed or was paid between our read and the claim.
            await bookingRepository.finalizePendingHold(
              hold.inventoryId,
              hold.operationId,
            );
            continue;
          }
        }

        const reservations =
          await bookingRepository.findSeatReservationsByOperationId(
            hold.operationId,
          );
        const hasConfirmed = reservations.some(
          (reservation) => reservation.status === "CONFIRMED",
        );

        if (hasConfirmed) {
          // Never release a sold seat. Keep the decrement and flag the record.
          await bookingRepository.finalizePendingHold(
            hold.inventoryId,
            hold.operationId,
          );
          if (booking) {
            await bookingRepository.updateById(String(booking._id), {
              $set: { status: BOOKING_STATUSES.PAYMENT_REVIEW },
            });
          }
          reviewRequired += 1;
          continue;
        }

        if (reservations.length > 0) {
          // HELD-only: a concurrently confirmed row is protected by the filter.
          await bookingRepository.deleteHeldSeatReservationsByOperationId(
            hold.operationId,
          );
        }

        const restored = await bookingRepository.releasePendingHold(
          hold.inventoryId,
          hold.operationId,
        );
        if (restored) restoredSeats += hold.count;

        if (booking) {
          const deleted = await bookingRepository.deleteIncompleteById(
            String(booking._id),
          );
          if (deleted) {
            await bookingRepository.deletePassengersByBookingId(String(booking._id));
          }
        }
        recoveredOperations += 1;
      } catch (error) {
        logger.error("Failed to recover an interrupted booking", error, {
          inventoryId: hold.inventoryId,
          operationId: hold.operationId,
        });
      }
    }

    // A recovery run may itself have died after claiming a booking but after
    // releasing its marker. Clean those orphans without touching sold seats.
    const staleRecovering = await bookingRepository.findStaleRecoveringBookings(cutoff);
    for (const orphan of staleRecovering) {
      try {
        const reservations = await bookingRepository.findSeatReservationsByBookingId(
          String(orphan._id),
        );
        if (reservations.some((reservation) => reservation.status === "CONFIRMED")) {
          await bookingRepository.updateById(String(orphan._id), {
            $set: { status: BOOKING_STATUSES.PAYMENT_REVIEW },
          });
          reviewRequired += 1;
          continue;
        }
        const deleted = await bookingRepository.deleteIncompleteById(String(orphan._id));
        if (deleted) {
          await bookingRepository.deletePassengersByBookingId(String(orphan._id));
          recoveredOperations += 1;
        }
      } catch (error) {
        logger.error("Failed to clean up a stale recovery claim", error, {
          bookingId: String(orphan._id),
        });
      }
    }

    return {
      recoveredOperations,
      restoredSeats,
      finalizedOperations,
      reviewRequired,
    };
  },
};
