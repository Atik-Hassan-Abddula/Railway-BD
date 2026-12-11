/** Bangladesh railway time helpers. Journey dates are Asia/Dhaka local dates. */
export const BD_TIME_ZONE = "Asia/Dhaka";
const BD_UTC_OFFSET = "+06:00";

/** `YYYY-MM-DD` for a moment in Bangladesh time. */
export function toDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BD_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Journey dates are Dhaka calendar days, even when MongoDB stores the instant
 * as the previous UTC day (e.g. 2030-01-14T18:00:00Z = 2030-01-15 in Dhaka).
 * Returns `YYYY-MM-DD`, or "" for missing/invalid values - never slices ISO.
 */
export function toJourneyDateKey(
  value: Date | string | null | undefined,
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return toDateKey(date);
}

/** Returns true only for a real `YYYY-MM-DD` calendar date. */
export function isValidDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Parses a `YYYY-MM-DD` journey date as midnight Bangladesh time. */
export function parseDateKey(dateKey: string): Date {
  if (!isValidDateKey(dateKey)) {
    throw new RangeError(`Invalid date key: ${dateKey}`);
  }
  return new Date(`${dateKey}T00:00:00${BD_UTC_OFFSET}`);
}

export function startOfJourneyDay(date: Date): Date {
  return parseDateKey(toDateKey(date));
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function isExpired(date: Date | string | null | undefined, now: Date = new Date()): boolean {
  if (!date) return false;
  return new Date(date).getTime() <= now.getTime();
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 60_000);
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const remainder = safe % 60;
  return hours > 0 ? `${hours}h ${remainder}m` : `${remainder}m`;
}
