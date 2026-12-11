import { BadRequestError, ConflictError, NotFoundError, ServiceUnavailableError } from "@/lib/api-error";
import { getAppBaseUrl } from "@/config/env";
import { BOOKING_STATUSES } from "@/constants/booking-status";
import { logger } from "@/lib/logger";
import type { CurrentUser } from "@/lib/session";
import { bookingRepository } from "@/repositories/booking.repository";
import { paymentRepository } from "@/repositories/payment.repository";
import {
  sslCommerzService,
  type SslCommerzValidationResponse,
} from "@/services/sslcommerz.service";
import { isExpired } from "@/utils/date-time";
import type {
  InitiatePaymentInput,
  PaymentCallbackInput,
  PaymentListQuery,
} from "@/validations/payment.schema";

/** Reuse a gateway session created this recently instead of opening a new one. */
const REUSABLE_PAYMENT_WINDOW_MS = 30 * 60_000;

export type PaymentApplicationStatus = "APPLIED" | "ALREADY_APPLIED" | "NOT_APPLIED";

export interface PaymentApplicationResult {
  status: PaymentApplicationStatus;
  paymentId: string;
  bookingId?: string;
  reason?: string;
}

function sanitizeApplyError(reason: string): string {
  return reason.replace(/[\r\n]+/g, " ").slice(0, 300);
}

/**
 * Parks a PAID payment only once retrying is pointless (permanent failure or
 * three attempts). Transient failures stay unapplied for reconciliation.
 */
async function markReviewWhenUnrecoverable(
  paymentId: string,
  reason: string | undefined,
  bookingId?: string,
): Promise<boolean> {
  const current = await paymentRepository.findById(paymentId).catch(() => null);
  const attempts = current?.applyAttempts ?? 0;
  if (!isPermanentApplyFailure(reason) && attempts < 3) return false;

  await paymentRepository
    .markReviewRequired(paymentId, reason ?? "Captured payment could not be applied")
    .catch(() => undefined);
  if (bookingId) {
    await bookingRepository
      .transitionStatus(
        bookingId,
        [BOOKING_STATUSES.PENDING, BOOKING_STATUSES.EXPIRED],
        { $set: { status: BOOKING_STATUSES.PAYMENT_REVIEW } },
      )
      .catch(() => undefined);
  }
  return true;
}

/** Failures that a retry cannot fix: the booking is gone, final or oversold. */
function isPermanentApplyFailure(reason?: string): boolean {
  const value = (reason ?? "").toLowerCase();
  return (
    value.includes("expired") ||
    value.includes("cancelled") ||
    value.includes("not found") ||
    value.includes("no seat reservations") ||
    value.includes("booking is ")
  );
}

function isDuplicateKeyError(
  error: unknown,
): error is { code: number; keyPattern?: Record<string, unknown>; keyValue?: Record<string, unknown> } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

/**
 * Maps a database duplicate-key error to a safe application error.
 * Never forwards the raw Mongo message, index name or key values.
 */
function mapDuplicatePaymentError(error: unknown): never {
  if (isDuplicateKeyError(error)) {
    const fields = { ...(error.keyPattern ?? {}), ...(error.keyValue ?? {}) };
    if ("bookingId" in fields) {
      throw new ConflictError("This booking already has a completed payment");
    }
    if ("valId" in fields) {
      throw new ConflictError("This SSLCommerz validation id has already been used");
    }
  }
  throw new ConflictError("Payment could not be completed due to a conflicting record");
}

function callbackUrls(path: string): string {
  const baseUrl = getAppBaseUrl();
  if (!baseUrl) {
    throw new ServiceUnavailableError(
      "APP_BASE_URL is not configured, so payment callbacks cannot be built",
    );
  }
  return `${baseUrl}${path}`;
}

/**
 * The browser callback is only a hint. This validates the server-side
 * SSLCommerz response against the payment we created:
 * - the validation id must belong to the same `tran_id`
 * - the amount must match exactly
 * - the currency must be BDT
 */
function assertValidated(
  validation: SslCommerzValidationResponse,
  payment: { transactionId?: string | null; amount: number },
): void {
  if (validation.status !== "VALID" && validation.status !== "VALIDATED") {
    throw new BadRequestError("SSLCommerz could not validate this payment");
  }

  if (
    !payment.transactionId ||
    !validation.tran_id ||
    validation.tran_id !== payment.transactionId
  ) {
    throw new BadRequestError("Validated transaction does not match this payment");
  }

  if (validation.amount === undefined || validation.amount === null || validation.amount === "") {
    throw new BadRequestError("Validated payment is missing an amount");
  }
  if (Math.abs(Number(validation.amount) - payment.amount) > 0.01) {
    throw new BadRequestError("Validated payment amount does not match the booking amount");
  }

  if ((validation.currency ?? "").toUpperCase() !== "BDT") {
    throw new BadRequestError("Validated payment currency is not BDT");
  }
}

export const paymentService = {
  async initiate(user: CurrentUser, input: InitiatePaymentInput) {
    const booking = await bookingRepository.findByIdForUser(input.bookingId, user.id);
    if (!booking) throw new NotFoundError("Booking");

    // A PAID payment may exist while booking.paymentStatus is still PENDING
    // (captured but not applied). Never open a second gateway session then.
    const paidPayment = await paymentRepository.findPaidByBookingId(String(booking._id));
    if (paidPayment) {
      const application = await paymentService
        .applyPayment(String(paidPayment._id))
        .catch(() => null);
      if (!application) {
        throw new ConflictError(
          "A payment was already captured for this booking but could not be reconciled. It is under manual review; do not pay again.",
        );
      }
      if (application.status === "NOT_APPLIED") {
        await paymentRepository.markReviewRequired(
          String(paidPayment._id),
          application.reason ?? "Captured payment could not be applied",
        );
        throw new ConflictError(
          "A payment was already captured for this booking but could not be applied. It is under manual review; do not pay again.",
        );
      }
      throw new ConflictError("This booking is already paid");
    }

    if (booking.paymentStatus === "PAID") {
      throw new ConflictError("This booking is already paid");
    }
    if (booking.creationState === "HOLDING") {
      throw new ConflictError("This booking is still being created; please retry shortly");
    }
    if (booking.status !== BOOKING_STATUSES.PENDING) {
      throw new BadRequestError("This booking is not awaiting payment");
    }
    if (isExpired(booking.expiresAt)) {
      throw new BadRequestError("This booking hold has expired. Please create a new booking.");
    }
    if (booking.totalAmount <= 0) {
      throw new BadRequestError("This booking has no payable amount");
    }
    if (!booking.contactPhone) {
      throw new BadRequestError("A contact phone number is required before payment");
    }

    // Reuse a recent gateway session instead of creating several.
    const reusable = await paymentRepository.findReusableInitiated(
      String(booking._id),
      new Date(Date.now() - REUSABLE_PAYMENT_WINDOW_MS),
    );
    if (reusable?.gatewayPageUrl && reusable.transactionId) {
      return {
        paymentId: String(reusable._id),
        transactionId: reusable.transactionId,
        gatewayPageUrl: reusable.gatewayPageUrl,
      };
    }

    const transactionId = `${booking.reference}-${Date.now()}`;
    const payment = await paymentRepository.create({
      bookingId: booking._id,
      userId: user.id,
      amount: booking.totalAmount,
      transactionId,
      status: "INITIATED",
    });

    try {
      const result = await sslCommerzService.initiateTransaction({
        total_amount: booking.totalAmount,
        currency: "BDT",
        tran_id: transactionId,
        success_url: callbackUrls("/api/v1/payments/success"),
        fail_url: callbackUrls("/api/v1/payments/fail"),
        cancel_url: callbackUrls("/api/v1/payments/cancel"),
        ipn_url: callbackUrls("/api/v1/payments/ipn"),
        cus_name: booking.contactName ?? user.name,
        cus_email: booking.contactEmail ?? user.email,
        cus_phone: booking.contactPhone,
        product_name: `RailWay BD booking ${booking.reference}`,
        product_category: "railway",
        product_profile: "general",
        shipping_method: "NO",
        num_of_item: booking.passengerIds.length,
      });

      await paymentRepository.updateById(String(payment._id), {
        gatewayPageUrl: result.gatewayPageUrl,
      });

      return {
        paymentId: String(payment._id),
        transactionId,
        gatewayPageUrl: result.gatewayPageUrl,
      };
    } catch (error) {
      await paymentRepository.updateById(String(payment._id), { status: "FAILED" });
      throw error;
    }
  },

  async handleSuccess(payload: PaymentCallbackInput) {
    const payment = await paymentRepository.findByTransactionId(payload.tran_id);
    if (!payment) throw new NotFoundError("Payment");

    if (payment.status === "PAID") {
      if (payload.val_id && payment.valId && payload.val_id !== payment.valId) {
        throw new ConflictError("This payment was already completed with a different validation id");
      }

      // Recovery: an already-PAID payment may still be missing its booking
      // and seat confirmation. Retry the idempotent application step.
      const application = await paymentService.applyPayment(String(payment._id));
      if (application.status === "NOT_APPLIED") {
        await markReviewWhenUnrecoverable(
          String(payment._id),
          application.reason,
          application.bookingId,
        );
        logger.warn("PAID payment could not be applied yet", {
          paymentId: String(payment._id),
          reason: application.reason,
        });
      }

      return (await paymentRepository.findById(String(payment._id))) ?? payment;
    }

    if (!payload.val_id) throw new BadRequestError("Missing SSLCommerz validation id");

    // Server-side validation is mandatory; callback parameters are not proof.
    const validation = await sslCommerzService.validateTransaction(payload.val_id);
    assertValidated(validation, payment);

    // A validation id may only ever complete one payment.
    const consumed = await paymentRepository.findByValId(payload.val_id);
    if (consumed && String(consumed._id) !== String(payment._id)) {
      throw new ConflictError("This SSLCommerz validation id has already been used");
    }

    const now = new Date();
    const booking = await bookingRepository.findById(String(payment.bookingId));

    // Only attempt to confirm when the booking and its holds are genuinely
    // still confirmable. Everything else is a captured payment that must be
    // preserved for review instead of being rejected and forgotten.
    let canConfirmNow = false;
    if (booking) {
      if (
        booking.status === BOOKING_STATUSES.CONFIRMED ||
        booking.status === BOOKING_STATUSES.COMPLETED
      ) {
        canConfirmNow = true;
      } else if (
        booking.status === BOOKING_STATUSES.PENDING &&
        booking.creationState !== "HOLDING" &&
        booking.paymentStatus !== "PAID" &&
        !isExpired(booking.expiresAt, now)
      ) {
        const reservationIds = booking.seatReservationIds.map(String);
        const reservations =
          reservationIds.length > 0
            ? await bookingRepository.findSeatReservationsByIds(reservationIds)
            : [];
        canConfirmNow =
          reservationIds.length > 0 &&
          reservations.length === reservationIds.length &&
          reservations.every(
            (reservation) =>
              reservation.status === "HELD" &&
              reservation.expiresAt &&
              reservation.expiresAt.getTime() > now.getTime(),
          );
      }
    }

    // Claim the payment exactly once. The unique index on valId is the final
    // guard against two concurrent callbacks consuming the same validation.
    const paidPayment = await paymentRepository
      .markPaidIfNotPaid(String(payment._id), {
        $set: {
          status: "PAID",
          valId: payload.val_id,
          bankTransactionId: payload.bank_tran_id ?? validation.bank_tran_id,
          cardType: payload.card_type ?? validation.card_type,
          gatewayResponse: validation,
          paidAt: now,
          capturedAt: now,
        },
      })
      .catch(async (error: unknown): Promise<never> => {
        if (isDuplicateKeyError(error)) {
          // The capture is real but cannot become this booking's PAID
          // payment (another one exists, or valId was consumed). Preserve the
          // evidence without touching the existing PAID record.
          await paymentRepository
            .recordCaptureEvidence(String(payment._id), {
              capturedAt: now,
              reason: "Captured payment conflicts with an existing PAID record",
              gatewayResponse: validation,
              bankTransactionId: payload.bank_tran_id ?? validation.bank_tran_id,
              cardType: payload.card_type ?? validation.card_type,
            })
            .catch(() => undefined);
          mapDuplicatePaymentError(error);
        }
        throw error;
      });

    if (!paidPayment) {
      const current = await paymentRepository.findById(String(payment._id));
      if (current?.status === "PAID") {
        const application = await paymentService.applyPayment(String(current._id));
        if (application.status === "NOT_APPLIED") {
          await paymentRepository
            .markReviewRequired(
              String(current._id),
              application.reason ?? "PAID payment could not be applied",
            )
            .catch(() => undefined);
        }
        return current;
      }
      throw new ConflictError("Payment could not be completed in its current state");
    }

    if (!canConfirmNow) {
      const reason = booking
        ? `Booking is ${booking.status} and can no longer be confirmed automatically`
        : "Booking not found";
      await paymentRepository
        .markReviewRequired(String(payment._id), reason)
        .catch(() => undefined);
      if (booking) {
        await bookingRepository
          .transitionStatus(
            String(booking._id),
            [BOOKING_STATUSES.PENDING, BOOKING_STATUSES.EXPIRED],
            { $set: { status: BOOKING_STATUSES.PAYMENT_REVIEW } },
          )
          .catch(() => undefined);
      }
      logger.warn("Captured payment parked for manual review", {
        paymentId: String(payment._id),
        bookingId: String(payment.bookingId),
        reason,
      });
      return (await paymentRepository.findById(String(payment._id))) ?? paidPayment;
    }

    // Apply the payment to the booking and seats. Failures leave the payment
    // PAID but unapplied so later callbacks, the IPN or reconciliation retry.
    const application = await paymentService.applyPayment(String(payment._id));
    if (application.status === "NOT_APPLIED") {
      await markReviewWhenUnrecoverable(
        String(payment._id),
        application.reason,
        application.bookingId,
      );
      logger.warn("Payment recorded as PAID but not applied yet", {
        paymentId: String(payment._id),
        bookingId: application.bookingId,
        reason: application.reason,
      });
    }

    return (await paymentRepository.findById(String(payment._id))) ?? paidPayment;
  },

  /**
   * Idempotently applies a PAID payment to its booking:
   * - confirms the booking exactly once (atomic, PENDING -> CONFIRMED)
   * - promotes the booking's seat holds to CONFIRMED and verifies them
   * - records `appliedAt` only after both steps are verified
   *
   * Safe to retry: it never decrements inventory, never creates reservations
   * and never changes the payment status.
   */
  async applyPayment(paymentId: string): Promise<PaymentApplicationResult> {
    const payment = await paymentRepository.findById(paymentId);
    if (!payment) throw new NotFoundError("Payment");

    if (payment.status !== "PAID") {
      return {
        status: "NOT_APPLIED",
        paymentId,
        reason: `Payment status is ${payment.status}`,
      };
    }

    if (payment.appliedAt) {
      return {
        status: "ALREADY_APPLIED",
        paymentId,
        bookingId: String(payment.bookingId),
      };
    }

    await paymentRepository.incrementApplyAttempts(paymentId);

    const booking = await bookingRepository.findById(String(payment.bookingId));
    if (!booking) {
      const reason = "Booking not found";
      await paymentRepository.recordApplyError(paymentId, reason);
      return { status: "NOT_APPLIED", paymentId, reason };
    }

    if (booking.creationState === "HOLDING") {
      const reason = "Booking creation is still in progress";
      await paymentRepository.recordApplyError(paymentId, reason);
      return {
        status: "NOT_APPLIED",
        paymentId,
        bookingId: String(booking._id),
        reason,
      };
    }

    if (
      booking.status === BOOKING_STATUSES.EXPIRED ||
      booking.status === BOOKING_STATUSES.CANCELLED
    ) {
      const reason = `Booking is ${booking.status}`;
      await paymentRepository.recordApplyError(paymentId, reason);
      return {
        status: "NOT_APPLIED",
        paymentId,
        bookingId: String(booking._id),
        reason,
      };
    }

    let confirmedBooking = booking;

    if (booking.status === BOOKING_STATUSES.PENDING) {
      // Fresh timestamp immediately before this expiry-sensitive update -
      // never reuse an earlier one. The same value is stored as `confirmedAt`.
      const confirmNow = new Date();
      const confirmed = await bookingRepository.confirmIfPending(
        String(booking._id),
        confirmNow,
      );
      if (confirmed) {
        confirmedBooking = confirmed;
      } else {
        // Another request may have confirmed it, or the hold expired between
        // our read and the atomic update.
        const reloaded = await bookingRepository.findById(String(booking._id));
        if (!reloaded || reloaded.status !== BOOKING_STATUSES.CONFIRMED) {
          const reason = sanitizeApplyError(
            reloaded && isExpired(reloaded.expiresAt, confirmNow)
              ? "Booking hold expired before confirmation"
              : `Booking could not be confirmed (status: ${reloaded?.status ?? "missing"})`,
          );
          await paymentRepository.recordApplyError(paymentId, reason);
          return {
            status: "NOT_APPLIED",
            paymentId,
            bookingId: String(booking._id),
            reason,
          };
        }
        confirmedBooking = reloaded;
      }
    } else if (
      booking.status !== BOOKING_STATUSES.CONFIRMED &&
      booking.status !== BOOKING_STATUSES.COMPLETED
    ) {
      const reason = `Booking is ${booking.status}`;
      await paymentRepository.recordApplyError(paymentId, reason);
      return {
        status: "NOT_APPLIED",
        paymentId,
        bookingId: String(booking._id),
        reason,
      };
    }

    const reservationIds = confirmedBooking.seatReservationIds.map(String);
    if (reservationIds.length === 0) {
      const reason = "Booking has no seat reservations";
      await paymentRepository.recordApplyError(paymentId, reason);
      return {
        status: "NOT_APPLIED",
        paymentId,
        bookingId: String(confirmedBooking._id),
        reason,
      };
    }

    // A separate fresh timestamp: time has passed since the booking update,
    // and a hold that expired in between must not be confirmed.
    const seatNow = new Date();
    await bookingRepository.confirmSeatReservations(reservationIds, seatNow);

    // Verify against the persisted state instead of trusting update counts.
    const reservations = await bookingRepository.findSeatReservationsByIds(reservationIds);
    const seatsConfirmed =
      reservations.length === reservationIds.length &&
      reservations.every((reservation) => reservation.status === "CONFIRMED");

    if (!seatsConfirmed) {
      const reason = "Seat reservations were not all confirmed";
      await paymentRepository.recordApplyError(paymentId, reason);
      return {
        status: "NOT_APPLIED",
        paymentId,
        bookingId: String(confirmedBooking._id),
        reason,
      };
    }

    const applied = await paymentRepository.markAppliedIfPaid(paymentId, new Date());
    if (!applied) {
      const current = await paymentRepository.findById(paymentId);
      if (current?.appliedAt) {
        return {
          status: "ALREADY_APPLIED",
          paymentId,
          bookingId: String(current.bookingId),
        };
      }
      return {
        status: "NOT_APPLIED",
        paymentId,
        bookingId: String(confirmedBooking._id),
        reason: "Payment application was claimed by another request",
      };
    }

    return {
      status: "APPLIED",
      paymentId,
      bookingId: String(confirmedBooking._id),
    };
  },

  /**
   * Durable reconciliation for captured payments that were never applied.
   * Retries the idempotent application, then parks permanently stuck records
   * for manual review instead of leaving them invisible.
   */
  async reconcileUnappliedPayments(limit = 50) {
    const payments = await paymentRepository.findUnappliedPaid(limit);
    let applied = 0;
    let review = 0;
    let deferred = 0;

    for (const payment of payments) {
      const result = await paymentService.applyPayment(String(payment._id));

      if (result.status === "APPLIED" || result.status === "ALREADY_APPLIED") {
        applied += 1;
        continue;
      }

      const attempts = (payment.applyAttempts ?? 0) + 1;
      if (!isPermanentApplyFailure(result.reason) && attempts < 3) {
        deferred += 1;
        continue;
      }

      await paymentRepository
        .markReviewRequired(
          String(payment._id),
          result.reason ?? "Captured payment could not be applied",
        )
        .catch(() => undefined);
      if (result.bookingId) {
        await bookingRepository
          .transitionStatus(
            result.bookingId,
            [BOOKING_STATUSES.PENDING, BOOKING_STATUSES.EXPIRED],
            { $set: { status: BOOKING_STATUSES.PAYMENT_REVIEW } },
          )
          .catch(() => undefined);
      }
      review += 1;
    }

    return { processed: payments.length, applied, review, deferred };
  },

  /** IPN is the authoritative server-to-server notification. */
  async handleIpn(payload: PaymentCallbackInput) {
    return paymentService.handleSuccess(payload);
  },

  async handleFailure(payload: PaymentCallbackInput) {
    const payment = await paymentRepository.findByTransactionId(payload.tran_id);
    if (!payment) throw new NotFoundError("Payment");

    const updated = await paymentRepository.updateIfNotPaid(String(payment._id), {
      $set: { status: "FAILED", gatewayResponse: payload },
    });
    if (!updated) {
      const current = await paymentRepository.findById(String(payment._id));
      if (current?.status === "PAID") return current;
      throw new ConflictError("Payment could not be updated in its current state");
    }
    return updated;
  },

  async handleCancel(payload: PaymentCallbackInput) {
    const payment = await paymentRepository.findByTransactionId(payload.tran_id);
    if (!payment) throw new NotFoundError("Payment");

    const updated = await paymentRepository.updateIfNotPaid(String(payment._id), {
      $set: { status: "CANCELLED", gatewayResponse: payload },
    });
    if (!updated) {
      const current = await paymentRepository.findById(String(payment._id));
      if (current?.status === "PAID") return current;
      throw new ConflictError("Payment could not be updated in its current state");
    }
    return updated;
  },

  async list(user: CurrentUser, query: PaymentListQuery) {
    return paymentRepository.list({
      page: query.page,
      limit: query.limit,
      status: query.status,
      bookingId: query.bookingId,
      userId: user.id,
    });
  },
};
