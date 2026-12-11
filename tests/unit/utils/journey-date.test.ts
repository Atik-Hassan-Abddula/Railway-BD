import { describe, expect, it } from "vitest";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { toJourneyDateKey } from "@/utils/date-time";

describe("toJourneyDateKey", () => {
  it("keeps an already-normalized Dhaka date key", () => {
    expect(toJourneyDateKey("2030-01-15")).toBe("2030-01-15");
  });

  it("converts the MongoDB midnight instant to the Dhaka journey date", () => {
    // 2030-01-15 00:00 Asia/Dhaka == 2030-01-14T18:00:00Z
    expect(toJourneyDateKey("2030-01-14T18:00:00.000Z")).toBe("2030-01-15");
    expect(toJourneyDateKey(new Date("2030-01-14T18:00:00.000Z"))).toBe("2030-01-15");
  });

  it("handles the moments around Dhaka midnight", () => {
    expect(toJourneyDateKey("2030-01-14T17:59:59.999Z")).toBe("2030-01-14");
    expect(toJourneyDateKey("2030-01-14T18:00:00.000Z")).toBe("2030-01-15");
    expect(toJourneyDateKey("2030-01-15T18:00:00.000Z")).toBe("2030-01-16");
  });

  it("returns an empty value for missing or invalid input", () => {
    expect(toJourneyDateKey(null)).toBe("");
    expect(toJourneyDateKey(undefined)).toBe("");
    expect(toJourneyDateKey("")).toBe("");
    expect(toJourneyDateKey("not-a-date")).toBe("");
  });

  it("does not change how departure/arrival instants are displayed", () => {
    const formatted = formatScheduleDateTime("2030-01-14T18:00:00.000Z");
    expect(formatted).toContain("15 Jan 2030");
    expect(formatted).toContain("00:00");
  });
});
