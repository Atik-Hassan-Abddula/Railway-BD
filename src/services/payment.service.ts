import { BadRequestError, ConflictError, NotFoundError, ServiceUnavailableError } from "@/lib/api-error";
import { getAppBaseUrl } from "@/config/env";
import { BOOKING_STATUSES } from "@/constants/booking-status";
import type { CurrentUser } from "@/lib/session";
import { bookingRepository } from "@/repositories/booking.repository";
import { paymentRepository } from "@/repositories/payment.repository";
import { sslCommerzService } from "@/services/sslcommerz.service";
import { isExpired } from "@/utils/date-time";
import type {
  InitiatePaymentInput,
  PaymentCallbackInput,
  PaymentListQuery,
} from "@/validations/payment.schema";

function callbackUrls(path: string): string {
  const baseUrl = getAppBaseUrl();
  if (!baseUrl) {
    throw new ServiceUnavailableError(
      "APP_BASE_URL is not configured, so payment callbacks cannot be built",
    );
  }
  return `${baseUrl}${path}`;
}

function assertValidated(
  validation: { status: string; amount?: string },
  expectedAmount: number,
): void {
  const validStatus = validation.status === "VALID" || validation.status === "VALIDATED";
  if (!validStatus) throw new BadRequestError("SSLCommerz could not validate this payment");

  if (validation.amount && Math.abs(Number(validation.amount) - expectedAmount) > 0.01) {
    throw new BadRequestError("Validated payment amount does not match the booking amount");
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
        cus_phone: booking.contactPhone ?? "01700000000",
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
    if (payment.status === "PAID") return payment;
    if (!payload.val_id) throw new BadRequestError("Missing SSLCommerz validation id");

    const validation = await sslCommerzService.validateTransaction(payload.val_id);
    assertValidated(validation, payment.amount);

    await bookingRepository.updateById(String(payment.bookingId), {
      $set: {
        status: BOOKING_STATUSES.CONFIRMED,
        paymentStatus: "PAID",
        confirmedAt: new Date(),
      },
    });

    return paymentRepository.updateById(String(payment._id), {
      $set: {
        status: "PAID",
        valId: payload.val_id,
        bankTransactionId: payload.bank_tran_id ?? validation.bank_tran_id,
        cardType: payload.card_type ?? validation.card_type,
        gatewayResponse: validation,
        paidAt: new Date(),
      },
    });
  },

  /** IPN is the authoritative server-to-server notification. */
  async handleIpn(payload: PaymentCallbackInput) {
    return this.handleSuccess(payload);
  },

  async handleFailure(payload: PaymentCallbackInput) {
    const payment = await paymentRepository.findByTransactionId(payload.tran_id);
    if (!payment) throw new NotFoundError("Payment");
    if (payment.status === "PAID") return payment;

    return paymentRepository.updateById(String(payment._id), {
      $set: {
        status: "FAILED",
        gatewayResponse: payload,
      },
    });
  },

  async handleCancel(payload: PaymentCallbackInput) {
    const payment = await paymentRepository.findByTransactionId(payload.tran_id);
    if (!payment) throw new NotFoundError("Payment");
    if (payment.status === "PAID") return payment;

    return paymentRepository.updateById(String(payment._id), {
      $set: {
        status: "CANCELLED",
        gatewayResponse: payload,
      },
    });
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
