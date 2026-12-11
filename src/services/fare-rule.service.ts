import { ConflictError, NotFoundError, ServiceUnavailableError, ValidationError } from "@/lib/api-error";
import { fareRuleRepository } from "@/repositories/fare-rule.repository";
import type {
  CreateFareRuleInput,
  FareRuleListQuery,
  UpdateFareRuleInput,
} from "@/validations/fare-rule.schema";

export type FareSource = "COACH_BASE_FARE" | "FARE_RULE";

export interface FareCalculationInput {
  distanceKm: number;
  passengerCount: number;
  trainType?: string;
  coachType?: string;
  /** Admin-configured Coach.baseFare (BDT per seat), if any. */
  coachBaseFare?: number | null;
  fareMultiplier?: number;
}

export interface FareCalculationResult {
  /** Rounded final amount for one seat (kept for existing callers). */
  perPassenger: number;
  totalAmount: number;
  currency: "BDT";
  fareRuleId: string | null;
  baseAmount: number;
  reservationCharge: number;
  vatPercent: number;
  multiplier: number;
  fareSource: FareSource;
}

export const fareRuleService = {
  async list(query: FareRuleListQuery) {
    return fareRuleRepository.list(query);
  },

  async getById(id: string) {
    const rule = await fareRuleRepository.findById(id);
    if (!rule) throw new NotFoundError("Fare rule");
    return rule;
  },

  async create(input: CreateFareRuleInput) {
    if (input.effectiveTo && input.effectiveTo.getTime() <= input.effectiveFrom.getTime()) {
      throw new ValidationError("effectiveTo must be after effectiveFrom");
    }

    const overlapping = await fareRuleRepository.findOverlapping({
      trainType: input.trainType,
      coachType: input.coachType,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo,
    });
    if (overlapping) {
      throw new ConflictError(`This fare rule overlaps with "${overlapping.name}"`);
    }

    return fareRuleRepository.create(input);
  },

  async update(id: string, input: UpdateFareRuleInput) {
    const existing = await fareRuleRepository.findById(id);
    if (!existing) throw new NotFoundError("Fare rule");

    const effectiveFrom = input.effectiveFrom ?? existing.effectiveFrom;
    const effectiveTo = input.effectiveTo ?? existing.effectiveTo ?? undefined;
    if (effectiveTo && effectiveTo.getTime() <= effectiveFrom.getTime()) {
      throw new ValidationError("effectiveTo must be after effectiveFrom");
    }

    const isActive = input.isActive ?? existing.isActive;
    if (isActive !== false) {
      const overlapping = await fareRuleRepository.findOverlapping({
        trainType: input.trainType ?? existing.trainType ?? undefined,
        coachType: input.coachType ?? existing.coachType ?? undefined,
        effectiveFrom,
        effectiveTo,
        excludeId: id,
      });
      if (overlapping) {
        throw new ConflictError(`This fare rule overlaps with "${overlapping.name}"`);
      }
    }

    return fareRuleRepository.updateById(id, input);
  },

  /**
   * The only fare calculation path. The client never supplies a price -
   * the server derives it from the route distance, seat class, train type
   * and schedule multiplier, and the resulting amount is persisted on the
   * booking.
   */
  async calculateFare(input: FareCalculationInput): Promise<FareCalculationResult> {
    const rule = await fareRuleRepository.findActiveForFare({
      trainType: input.trainType,
      coachType: input.coachType,
    });

    const hasCoachBaseFare =
      input.coachBaseFare !== undefined && input.coachBaseFare !== null;
    const ruleBase = rule
      ? Math.max(rule.minimumFare ?? 0, rule.baseRatePerKm * input.distanceKm)
      : null;

    if (!hasCoachBaseFare && ruleBase === null) {
      throw new ServiceUnavailableError(
        "No fare is configured for this coach. Set a coach base fare or an active fare rule.",
      );
    }

    // A coach base fare replaces only the distance/minimum base. A matched
    // rule still contributes reservation charge, VAT and the multiplier.
    const baseAmount = hasCoachBaseFare ? (input.coachBaseFare as number) : (ruleBase as number);
    const reservationCharge = rule?.reservationCharge ?? 0;
    const vatPercent = rule?.vatPercent ?? 0;
    const multiplier =
      input.fareMultiplier && input.fareMultiplier > 0 ? input.fareMultiplier : 1;

    const withReservation = baseAmount + reservationCharge;
    const withVat = withReservation * (1 + vatPercent / 100);
    const perPassenger = Math.round(withVat * multiplier);

    return {
      perPassenger,
      totalAmount: perPassenger * input.passengerCount,
      currency: "BDT",
      fareRuleId: rule ? String(rule._id) : null,
      baseAmount,
      reservationCharge,
      vatPercent,
      multiplier,
      fareSource: hasCoachBaseFare ? "COACH_BASE_FARE" : "FARE_RULE",
    };
  },
};
