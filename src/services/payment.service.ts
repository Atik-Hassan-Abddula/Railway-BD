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

    if (booking.paymentStatus === "PAID") {
      throw new ConflictError("This booking is already paid");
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
      return payment;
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

    const booking = await bookingRepository.findById(String(payment.bookingId));
    if (!booking) throw new NotFoundError("Booking");

    if (
      booking.status === BOOKING_STATUSES.CANCELLED ||
      booking.status === BOOKING_STATUSES.EXPIRED
    ) {
      throw new ConflictError("This booking is no longer payable");
    }
    if (booking.status !== BOOKING_STATUSES.PENDING) {
      throw new ConflictError("This booking is not awaiting payment");
    }
    if (booking.paymentStatus === "PAID") {
      throw new ConflictError("This booking has already been paid");
    }
    if (isExpired(booking.expiresAt)) {
      throw new ConflictError("The seat hold for this booking has expired");
    }

    const reservationIds = booking.seatReservationIds.map(String);
    if (reservationIds.length === 0) {
      throw new ConflictError("This booking has no seat hold");
    }
    const reservations = await bookingRepository.findSeatReservationsByIds(reservationIds);
    const now = new Date();
    const holdsValid =
      reservations.length === reservationIds.length &&
      reservations.every(
        (reservation) =>
          reservation.status === "HELD" &&
          reservation.expiresAt &&
          reservation.expiresAt.getTime() > now.getTime(),
      );
    if (!holdsValid) {
      throw new ConflictError("The seat hold for this booking is no longer valid");
    }

    // Claim the payment exactly once. The unique index on valId is the final
    // guard against two concurrent callbacks consuming the same validation.
    const paidPayment = await paymentRepository.markPaidIfNotPaid(String(payment._id), {
      $set: {
        status: "PAID",
        valId: payload.val_id,
        bankTransactionId: payload.bank_tran_id ?? validation.bank_tran_id,
        cardType: payload.card_type ?? validation.card_type,
        gatewayResponse: validation,
        paidAt: now,
      },
    });

    if (!paidPayment) {
      const current = await paymentRepository.findById(String(payment._id));
      if (current?.status === "PAID") return current;
      throw new ConflictError("Payment could not be completed in its current state");
    }

    // Confirm the booking at most once. Without transactions a rare partial
    // failure can leave the payment PAID while the booking is not confirmed;
    // that case is logged for manual reconciliation instead of hidden.
    const confirmedBooking = await bookingRepository.confirmIfPending(String(payment.bookingId));
    if (!confirmedBooking) {
      logger.error(
        "Payment recorded as PAID but booking was not confirmed - manual reconciliation required",
        undefined,
        { paymentId: String(payment._id), bookingId: String(payment.bookingId) },
      );
      throw new ConflictError(
        "Payment was recorded, but the booking is no longer awaiting payment. Contact support.",
      );
    }

    const confirmedSeats = await bookingRepository.confirmSeatReservations(reservationIds);
    if (confirmedSeats.modifiedCount !== reservationIds.length) {
      logger.error(
        "Booking confirmed but not all seat holds were promoted to CONFIRMED",
        undefined,
        {
          bookingId: String(payment.bookingId),
          expected: reservationIds.length,
          modified: confirmedSeats.modifiedCount,
        },
      );
    }

    return paidPayment;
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
