import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCronSecretMock, expireMock, cleanupMock, recoverMock, reconcileMock } =
  vi.hoisted(() => ({
    getCronSecretMock: vi.fn(),
    expireMock: vi.fn(),
    cleanupMock: vi.fn(),
    recoverMock: vi.fn(),
    reconcileMock: vi.fn(),
  }));

vi.mock("@/config/env", () => ({ getCronSecret: getCronSecretMock }));

vi.mock("@/services/booking.service", () => ({
  bookingService: {
    expirePendingBookings: expireMock,
    cleanupExpiredHolds: cleanupMock,
    recoverInterruptedBookings: recoverMock,
  },
}));

vi.mock("@/services/payment.service", () => ({
  paymentService: { reconcileUnappliedPayments: reconcileMock },
}));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/v1/internal/expire-bookings/route";

const TEST_SECRET = "test-only-cron-secret";

function cronRequest(headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/v1/internal/expire-bookings", {
    method: "GET",
    headers,
  });
}

beforeEach(() => {
  getCronSecretMock.mockReturnValue(TEST_SECRET);
  expireMock.mockResolvedValue({ expired: 1, releasedSeats: 2, paymentReview: 0 });
  cleanupMock.mockResolvedValue(3);
  recoverMock.mockResolvedValue({
    recoveredOperations: 1,
    restoredSeats: 2,
    finalizedOperations: 0,
    reviewRequired: 0,
  });
  reconcileMock.mockResolvedValue({ processed: 1, applied: 1, review: 0, deferred: 0 });
});

describe("cron endpoint authorization", () => {
  it("rejects a request without a secret", async () => {
    const response = await GET(cronRequest());
    expect(response.status).toBe(403);
    expect(expireMock).not.toHaveBeenCalled();
  });

  it("rejects an incorrect secret", async () => {
    const response = await GET(cronRequest({ authorization: "Bearer wrong-secret" }));
    expect(response.status).toBe(403);
    expect(expireMock).not.toHaveBeenCalled();
  });

  it("accepts the configured secret via bearer token", async () => {
    const response = await GET(cronRequest({ authorization: `Bearer ${TEST_SECRET}` }));
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.data).toEqual({
      expired: 1,
      releasedSeats: 2,
      paymentReview: 0,
      releasedHolds: 3,
      recovery: {
        recoveredOperations: 1,
        restoredSeats: 2,
        finalizedOperations: 0,
        reviewRequired: 0,
      },
      payments: { processed: 1, applied: 1, review: 0, deferred: 0 },
    });
    expect(expireMock).toHaveBeenCalledTimes(1);
    expect(recoverMock).toHaveBeenCalledTimes(1);
    expect(cleanupMock).toHaveBeenCalledTimes(1);
    expect(reconcileMock).toHaveBeenCalledTimes(1);
  });

  it("accepts the configured secret via x-cron-secret", async () => {
    const response = await GET(cronRequest({ "x-cron-secret": TEST_SECRET }));
    expect(response.status).toBe(200);
  });

  it("refuses to run when CRON_SECRET is not configured", async () => {
    getCronSecretMock.mockImplementation(() => {
      throw new Error("Missing required environment variable");
    });

    const response = await GET(cronRequest({ authorization: `Bearer ${TEST_SECRET}` }));
    expect(response.status).toBe(503);
    expect(expireMock).not.toHaveBeenCalled();
  });
});
