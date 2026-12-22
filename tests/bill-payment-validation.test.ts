import { describe, expect, it } from "vitest";
import { billPaymentSchema } from "../src/lib/bill-payment-validation";

const validPayment = {
  sourceAccountNumber: "1000000001",
  type: "ELECTRICITY",
  accountReference: "METER-12345",
  amount: "12.50",
  otp: "123456",
  idempotencyKey: "a-valid-idempotency-key",
};

describe("billPaymentSchema", () => {
  it("accepts a valid simulated bill payment", () => {
    expect(billPaymentSchema.safeParse(validPayment).success).toBe(true);
  });

  it("rejects malformed account numbers, biller types and references", () => {
    expect(billPaymentSchema.safeParse({ ...validPayment, sourceAccountNumber: "1" }).success).toBe(false);
    expect(billPaymentSchema.safeParse({ ...validPayment, type: "UNSUPPORTED" }).success).toBe(false);
    expect(billPaymentSchema.safeParse({ ...validPayment, accountReference: " " }).success).toBe(false);
  });
});
