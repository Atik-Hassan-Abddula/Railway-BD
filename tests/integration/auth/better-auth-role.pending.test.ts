/**
 * These flows need a real isolated MongoDB instance. The production Atlas
 * database must never be used from tests, and no isolated test server is
 * available in this environment. They were verified manually in Phase 3.
 */
import { describe, it } from "vitest";

describe("Better Auth role security (pending: needs isolated MongoDB)", () => {
  it.todo("signup always assigns PASSENGER");
  it.todo("client-supplied ADMIN role is ignored");
  it.todo("client-supplied SUPER_ADMIN role is ignored");
  it.todo("a user cannot modify their own role");
  it.todo("profile creation is idempotent against an isolated database");
});

describe("Ticket checker verification (pending: no endpoint exists)", () => {
  it.todo("Ticket Checker can verify a booking - no verification API exists yet");
});
