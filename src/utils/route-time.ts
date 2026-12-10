/**
 * Route timing helpers.
 *
 * Route stop offsets are expressed in minutes after the route's departure
 * (see `RouteStop` in `src/models/route.model.ts`). The longest declared
 * offset is the most reliable duration the route currently exposes; routes
 * without offsets return `null` so callers can skip the check instead of
 * inventing a duration.
 */
export interface RouteStopOffsetLike {
  arrivalOffsetMinutes?: number | null;
  departureOffsetMinutes?: number | null;
}

export function routeDurationMinutes(
  stops: readonly RouteStopOffsetLike[],
): number | null {
  let longest: number | null = null;

  for (const stop of stops) {
    for (const offset of [stop.arrivalOffsetMinutes, stop.departureOffsetMinutes]) {
      if (typeof offset !== "number" || !Number.isFinite(offset)) continue;
      longest = longest === null ? offset : Math.max(longest, offset);
    }
  }

  return longest;
}
