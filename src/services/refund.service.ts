import { BadRequestError, ConflictError, NotFoundError, NotImplementedError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { bookingRepository } from "@/repositories/booking.repository";
import { paymentRepository } from "@/repositories/payment.repository";
import { refundRepository } from "@/repositories/refund.repository";
import type {
  ProcessRefundInput,
  RefundListQuery,
  RequestRefundInput,
} from "@/validations/refund.schema";

export const refundService = {
  async request(user: CurrentUser, input: RequestRefundInput) {
    const booking = await bookingRepository.findByIdForUser(input.bookingId, user.id);
    if (!booking) throw new NotFoundError("Booking");

    if (booking.paymentStatus !== "PAID") {
      throw new BadRequestError("Only paid bookings can be refunded");
    }

    const existing = await refundRepository.findByBookingId(input.bookingId);
    if (existing) throw new ConflictError("A refund request already exists for this booking");

    const payment = await paymentRepository.findByBookingId(input.bookingId);
    if (!payment || payment.status !== "PAID") {
      throw new BadRequestError("No completed payment was found for this booking");
    }

    const refundableAmount = payment.amount - (payment.refundedAmount ?? 0);
    if (refundableAmount <= 0) throw new BadRequestError("Nothing left to refund");

    return refundRepository.create({
      paymentId: payment._id,
      bookingId: booking._id,
      userId: user.id,
      amount: refundableAmount,
      reason: input.reason,
      status: "PENDING",
    });
  },

  async list(user: CurrentUser, query: RefundListQuery) {
    return refundRepository.list({
      page: query.page,
      limit: query.limit,
      status: query.status,
      userId: user.id,
    });
  },

  async process(admin: CurrentUser, id: string, input: ProcessRefundInput) {
    const refund = await refundRepository.findById(id);
    if (!refund) throw new NotFoundError("Refund");

    if (refund.status !== "PENDING") {
      throw new BadRequestError("Only pending refunds can be processed");
    }

    if (input.status === "REJECTED") {
      return refundRepository.updateById(id, {
        $set: {
          status: "REJECTED",
          notes: input.notes,
          processedBy: admin.id,
          processedAt: new Date(),
        },
      });
    }

    if (input.status === "PROCESSED") {
      // TODO: call sslCommerzService.refundTransaction() once the merchant
      // account supports refunds, then mark the payment/booking as refunded.
      throw new NotImplementedError(
        "Gateway refunds are not implemented. Approve the refund and process it in the SSLCommerz merchant panel.",
      );
    }

    return refundRepository.updateById(id, {
      $set: {
        status: "APPROVED",
        notes: input.notes,
        processedBy: admin.id,
        processedAt: new Date(),
      },
    });
  },
};
