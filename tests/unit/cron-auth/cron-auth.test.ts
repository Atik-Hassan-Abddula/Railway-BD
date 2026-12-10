import { describe, expect, it } from "vitest";
import { verifyCronSecret } from "@/lib/cron-auth";

describe("verifyCronSecret", () => {
  it("accepts the exact secret", () => {
    expect(verifyCronSecret("test-cron-secret", "test-cron-secret")).toBe(true);
  });

  it("rejects a different secret of the same length", () => {
    expect(verifyCronSecret("test-cron-secret", "test-cron-secreT")).toBe(false);
  });

  it("rejects a secret with a different length", () => {
    expect(verifyCronSecret("short", "a-much-longer-secret")).toBe(false);
  });

  it("rejects missing values", () => {
    expect(verifyCronSecret(null, "test-cron-secret")).toBe(false);
    expect(verifyCronSecret("test-cron-secret", null)).toBe(false);
    expect(verifyCronSecret(undefined, undefined)).toBe(false);
    expect(verifyCronSecret("", "test-cron-secret")).toBe(false);
  });
});
