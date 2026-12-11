import { beforeEach, describe, expect, it, vi } from "vitest";

const { findActiveForFareMock } = vi.hoisted(() => ({
  findActiveForFareMock: vi.fn(),
}));

vi.mock("@/repositories/fare-rule.repository", () => ({
  fareRuleRepository: { findActiveForFare: findActiveForFareMock },
}));

import { ServiceUnavailableError } from "@/lib/api-error";
import { fareRuleService } from "@/services/fare-rule.service";

function rule(overrides: Record<string, unknown> = {}) {
  return {
    _id: "rule-1",
    baseRatePerKm: 3,
    minimumFare: 100,
    reservationCharge: 20,
    vatPercent: 10,
    ...overrides,
  };
}

beforeEach(() => {
  findActiveForFareMock.mockReset();
});

describe("fareRuleService.calculateFare", () => {
  it("keeps the existing Fare Rule calculation when the coach has no baseFare", async () => {
    findActiveForFareMock.mockResolvedValue(rule());

    const result = await fareRuleService.calculateFare({
      distanceKm: 100,
      passengerCount: 1,
      trainType: "DEMU",
      coachType: "AC_CHAIR",
      coachBaseFare: null,
      fareMultiplier: 1.5,
    });

    expect(findActiveForFareMock).toHaveBeenCalledWith({
      trainType: "DEMU",
      coachType: "AC_CHAIR",
    });
    expect(result).toMatchObject({
      baseAmount: 300,
      reservationCharge: 20,
      vatPercent: 10,
      multiplier: 1.5,
      fareSource: "FARE_RULE",
      fareRuleId: "rule-1",
    });
    // (300 + 20) * 1.1 * 1.5 = 528
    expect(result.perPassenger).toBe(528);
    expect(result.totalAmount).toBe(528);
  });

  it("uses coach baseFare as the base while preserving rule charges, VAT and multiplier", async () => {
    findActiveForFareMock.mockResolvedValue(rule());

    const result = await fareRuleService.calculateFare({
      distanceKm: 100,
      passengerCount: 1,
      trainType: "DEMU",
      coachType: "SLEEPER",
      coachBaseFare: 500,
      fareMultiplier: 1,
    });

    expect(result).toMatchObject({
      baseAmount: 500,
      reservationCharge: 20,
      vatPercent: 10,
      multiplier: 1,
      fareSource: "COACH_BASE_FARE",
      fareRuleId: "rule-1",
    });
    expect(result.perPassenger).toBe(572); // (500 + 20) * 1.1
  });

  it("works from coach baseFare alone when no Fare Rule matches", async () => {
    findActiveForFareMock.mockResolvedValue(null);

    const result = await fareRuleService.calculateFare({
      distanceKm: 100,
      passengerCount: 1,
      trainType: "DEMU",
      coachType: "SLEEPER",
      coachBaseFare: 800,
      fareMultiplier: 1.25,
    });

    expect(result).toMatchObject({
      baseAmount: 800,
      reservationCharge: 0,
      vatPercent: 0,
      multiplier: 1.25,
      fareSource: "COACH_BASE_FARE",
      fareRuleId: null,
    });
    expect(result.perPassenger).toBe(1000);
  });

  it("stays unavailable when neither a coach baseFare nor a Fare Rule exists", async () => {
    findActiveForFareMock.mockResolvedValue(null);

    await expect(
      fareRuleService.calculateFare({
        distanceKm: 100,
        passengerCount: 1,
        trainType: "DEMU",
        coachType: "SLEEPER",
        coachBaseFare: null,
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
  });

  it("rounds each seat before the caller sums the total", async () => {
    findActiveForFareMock.mockResolvedValue(
      rule({ baseRatePerKm: 10.1, minimumFare: 0, reservationCharge: 0, vatPercent: 7.5 }),
    );

    const first = await fareRuleService.calculateFare({
      distanceKm: 33,
      passengerCount: 1,
      coachType: "AC_CHAIR",
    });
    const second = await fareRuleService.calculateFare({
      distanceKm: 33,
      passengerCount: 1,
      coachType: "AC_CHAIR",
    });

    // 333.3 * 1.075 = 358.2975 -> 358 per seat; two seats = 716.
    expect(first.perPassenger).toBe(358);
    expect(second.perPassenger).toBe(358);
    expect(first.perPassenger + second.perPassenger).toBe(716);
  });
});
