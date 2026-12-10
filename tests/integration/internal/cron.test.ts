import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCronSecretMock, expireMock, cleanupMock } = vi.hoisted(() => ({
  getCronSecretMock: vi.fn(),
  expireMock: vi.fn(),
  cleanupMock: vi.fn(),
}));

vi.mock("@/config/env", () => ({ getCronSecret: getCronSecretMock }));

vi.mock("@/services/booking.service", () => ({
  bookingService: {
    expirePendingBookings: expireMock,
    cleanupExpiredHolds: cleanupMock,
  },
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
  expireMock.mockResolvedValue({ expired: 1, releasedSeats: 2 });
  cleanupMock.mockResolvedValue(3);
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
    expect(body.success).toBe(true);
    expect(body.data).toEqual({ expired: 1, releasedSeats: 2, releasedHolds: 3 });
    expect(expireMock).toHaveBeenCalledTimes(1);
    expect(cleanupMock).toHaveBeenCalledTimes(1);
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
