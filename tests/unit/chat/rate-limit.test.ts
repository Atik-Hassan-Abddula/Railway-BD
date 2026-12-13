import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rate-limit";

describe("createRateLimiter", () => {
  it("allows requests up to the limit in a window", () => {
    const consume = createRateLimiter({ limit: 2, windowMs: 1000 });

    expect(consume("ip", 0)).toMatchObject({ allowed: true, remaining: 1 });
    expect(consume("ip", 100)).toMatchObject({ allowed: true, remaining: 0 });
    expect(consume("ip", 200)).toMatchObject({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 1,
    });
  });

  it("resets after the window and tracks keys independently", () => {
    const consume = createRateLimiter({ limit: 1, windowMs: 1000 });

    expect(consume("a", 0).allowed).toBe(true);
    expect(consume("b", 0).allowed).toBe(true);
    expect(consume("a", 500).allowed).toBe(false);
    expect(consume("a", 1000).allowed).toBe(true);
  });
});
