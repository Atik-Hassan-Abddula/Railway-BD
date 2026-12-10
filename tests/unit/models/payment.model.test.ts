import { describe, expect, it } from "vitest";
import { PaymentModel } from "@/models/payment.model";

/**
 * These assertions verify the database-level guard is declared on the schema.
 * They do not prove MongoDB enforces it under concurrency - that requires a
 * real MongoDB deployment with the index built.
 */
describe("payment schema duplicate-PAID protection", () => {
  it("declares a unique partial index on bookingId limited to PAID payments", () => {
    const indexes = PaymentModel.schema.indexes();
    const paidIndex = indexes.find(
      ([fields, options]) =>
        (fields as Record<string, unknown>).bookingId === 1 &&
        (options as Record<string, unknown>).partialFilterExpression !== undefined,
    );

    expect(paidIndex).toBeDefined();
    const [, options] = paidIndex!;
    expect(options).toMatchObject({
      unique: true,
      name: "payment_booking_paid_unique",
      partialFilterExpression: { status: "PAID" },
    });
  });

  it("does not make bookingId unconditionally unique", () => {
    const indexes = PaymentModel.schema.indexes();
    const unconditionalUnique = indexes.find(
      ([fields, options]) =>
        (fields as Record<string, unknown>).bookingId === 1 &&
        (options as Record<string, unknown>).unique === true &&
        (options as Record<string, unknown>).partialFilterExpression === undefined,
    );

    expect(unconditionalUnique).toBeUndefined();
  });
});
