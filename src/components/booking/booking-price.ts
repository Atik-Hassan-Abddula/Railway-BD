/**
 * Pure price presentation for the booking screen. Fares come from the public
 * seat-map response (itself calculated by the backend fare rules); the backend
 * recalculates the authoritative amount when the booking is created.
 */

export interface PriceSeatInfo {
  coachCode: string;
  coachType: string;
  seatNumber: string;
}

export interface PriceLine extends PriceSeatInfo {
  seatId: string;
  fare: number | null;
}

export interface PriceBreakdown {
  lines: PriceLine[];
  /** Sum of the fares that are known; never invented for unknown classes. */
  total: number;
  /** True when every selected seat has a published fare. */
  complete: boolean;
  passengerCount: number;
}

export function buildPriceBreakdown(
  selectedSeatIds: readonly string[],
  seatIndex: ReadonlyMap<string, PriceSeatInfo>,
  faresByCoachType: Readonly<Record<string, number | null>>,
): PriceBreakdown {
  const lines = selectedSeatIds.map((seatId): PriceLine => {
    const seat = seatIndex.get(seatId);
    const fare = seat ? (faresByCoachType[seat.coachType] ?? null) : null;
    return {
      seatId,
      seatNumber: seat?.seatNumber ?? seatId,
      coachCode: seat?.coachCode ?? "Coach",
      coachType: seat?.coachType ?? "UNKNOWN",
      fare: typeof fare === "number" ? fare : null,
    };
  });

  return {
    lines,
    total: lines.reduce((sum, line) => sum + (line.fare ?? 0), 0),
    complete: lines.length > 0 && lines.every((line) => line.fare !== null),
    passengerCount: lines.length,
  };
}
