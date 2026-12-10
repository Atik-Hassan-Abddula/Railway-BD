import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  bookingFindByIdForUserMock,
  paymentFindByBookingIdMock,
  refundCreateMock,
  refundFindByIdMock,
  refundFindByBookingIdMock,
  refundListMock,
  refundUpdateMock,
} = vi.hoisted(() => ({
  bookingFindByIdForUserMock: vi.fn(),
  paymentFindByBookingIdMock: vi.fn(),
  refundCreateMock: vi.fn(),
  refundFindByIdMock: vi.fn(),
  refundFindByBookingIdMock: vi.fn(),
  refundListMock: vi.fn(),
  refundUpdateMock: vi.fn(),
}));

vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: { findByIdForUser: bookingFindByIdForUserMock },
}));

vi.mock("@/repositories/payment.repository", () => ({
  paymentRepository: { findByBookingId: paymentFindByBookingIdMock },
}));

vi.mock("@/repositories/refund.repository", () => ({
  refundRepository: {
    create: refundCreateMock,
    findById: refundFindByIdMock,
    findByBookingId: refundFindByBookingIdMock,
    list: refundListMock,
    updateById: refundUpdateMock,
  },
}));

import { BadRequestError, NotFoundError, NotImplementedError } from "@/lib/api-error";
import { refundService } from "@/services/refund.service";
import type { CurrentUser } from "@/lib/session";
import { ROLES } from "@/config/roles.config";

const passenger: CurrentUser = {
  id: "user-a",
  email: "a@example.com",
  name: "A",
  role: ROLES.PASSENGER,
  emailVerified: true,
};
const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@example.com",
  name: "Admin",
  role: ROLES.ADMIN,
  emailVerified: true,
};

const bookingId = "64b7f0c2a1b2c3d4e5f60718";

function makeBooking(overrides: Record<string, unknown> = {}) {
  return { _id: bookingId, userId: "user-a", paymentStatus: "PAID", status: "CONFIRMED", ...overrides };
}

beforeEach(() => {
  refundCreateMock.mockResolvedValue({ _id: "refund-1", status: "PENDING" });
  refundUpdateMock.mockResolvedValue({ _id: "refund-1" });
});

describe("refund request ownership", () => {
  it("rejects a booking that does not belong to the passenger", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(null);
    await expect(
      refundService.request(passenger, { bookingId, reason: "test" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(refundCreateMock).not.toHaveBeenCalled();
  });

  it("rejects an unpaid booking", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(makeBooking({ paymentStatus: "PENDING" }));
    await expect(
      refundService.request(passenger, { bookingId, reason: "test" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("rejects a second refund request for the same booking", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(makeBooking());
    refundFindByBookingIdMock.mockResolvedValue({ _id: "refund-existing" });
    await expect(
      refundService.request(passenger, { bookingId, reason: "test" }),
    ).rejects.toBeInstanceOf(Error);
    expect(refundCreateMock).not.toHaveBeenCalled();
  });

  it("rejects when the payment is not completed", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(makeBooking());
    refundFindByBookingIdMock.mockResolvedValue(null);
    paymentFindByBookingIdMock.mockResolvedValue({ _id: "payment-1", status: "INITIATED" });
    await expect(
      refundService.request(passenger, { bookingId, reason: "test" }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it("creates a refund for an eligible own booking", async () => {
    bookingFindByIdForUserMock.mockResolvedValue(makeBooking());
    refundFindByBookingIdMock.mockResolvedValue(null);
    paymentFindByBookingIdMock.mockResolvedValue({
      _id: "payment-1",
      status: "PAID",
      amount: 500,
      refundedAmount: 0,
    });

    await refundService.request(passenger, { bookingId, reason: "test" });

    expect(refundCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-a", amount: 500, status: "PENDING" }),
    );
  });
});

describe("refund processing", () => {
  beforeEach(() => {
    refundFindByIdMock.mockResolvedValue({ _id: "refund-1", status: "PENDING" });
  });

  it("can reject a refund", async () => {
    await refundService.process(admin, "refund-1", { status: "REJECTED", notes: "no" });
    expect(refundUpdateMock).toHaveBeenCalledWith(
      "refund-1",
      expect.objectContaining({ $set: expect.objectContaining({ status: "REJECTED" }) }),
    );
  });

  it("can approve a refund", async () => {
    await refundService.process(admin, "refund-1", { status: "APPROVED" });
    expect(refundUpdateMock).toHaveBeenCalledWith(
      "refund-1",
      expect.objectContaining({ $set: expect.objectContaining({ status: "APPROVED" }) }),
    );
  });

  it("does not pretend a gateway refund happened", async () => {
    await expect(
      refundService.process(admin, "refund-1", { status: "PROCESSED" }),
    ).rejects.toBeInstanceOf(NotImplementedError);
  });
});

describe("refund listing", () => {
  it("always scopes the list to the caller (admin-wide listing is not implemented)", async () => {
    refundListMock.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });

    await refundService.list(admin, { page: 1, limit: 20 });
    expect(refundListMock).toHaveBeenCalledWith(expect.objectContaining({ userId: "admin-1" }));
  });
});
