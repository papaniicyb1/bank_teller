import { describe, expect, it } from "vitest";
import { scheduledPaymentSchema } from "../src/lib/scheduled-payment-validation";

const validSchedule = {
  accountNumber: "1000000001",
  type: "WATER",
  accountReference: "CUSTOMER-42",
  amount: "20.00",
  frequency: "MONTHLY",
  firstRunDate: "2027-01-31",
  otp: "123456",
  requestKey: "scheduled-request-key",
};

describe("scheduledPaymentSchema", () => {
  it("accepts a valid one-time or recurring instruction", () => {
    expect(scheduledPaymentSchema.safeParse(validSchedule).success).toBe(true);
    expect(scheduledPaymentSchema.safeParse({ ...validSchedule, frequency: "ONCE" }).success).toBe(true);
  });

  it("rejects malformed account references, dates, OTPs, and request keys", () => {
    expect(scheduledPaymentSchema.safeParse({ ...validSchedule, accountNumber: "x" }).success).toBe(false);
    expect(scheduledPaymentSchema.safeParse({ ...validSchedule, firstRunDate: "next-month" }).success).toBe(false);
    expect(scheduledPaymentSchema.safeParse({ ...validSchedule, otp: "123" }).success).toBe(false);
    expect(scheduledPaymentSchema.safeParse({ ...validSchedule, requestKey: "short" }).success).toBe(false);
  });
});
