import { describe, expect, it } from "vitest";
import { passengerListQuerySchema, passengerStatusSchema } from "@/validations/admin-passenger.schema";

describe("admin passenger schemas", () => {
  it("accepts valid list query", () => {
    const parsed = passengerListQuerySchema.parse({ page: "1", limit: "10", search: "rahim", status: "active" });
    expect(parsed.page).toBe(1);
    expect(parsed.status).toBe("active");
    expect(parsed.search).toBe("rahim");
  });

  it("rejects invalid status filter", () => {
    expect(() => passengerListQuerySchema.parse({ status: "blocked" })).toThrow();
  });

  it("accepts valid status update", () => {
    expect(passengerStatusSchema.parse({ isActive: false, reason: "Policy violation" })).toEqual({
      isActive: false,
      reason: "Policy violation",
    });
  });

  it("rejects missing isActive", () => {
    expect(() => passengerStatusSchema.parse({})).toThrow();
  });
});
