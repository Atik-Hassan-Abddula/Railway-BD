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

/** Parses a `YYYY-MM-DD` journey date as midnight Bangladesh time. */
export function parseDateKey(dateKey: string): Date {
  const parsed = new Date(`${dateKey}T00:00:00${BD_UTC_OFFSET}`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }
  return parsed;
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
