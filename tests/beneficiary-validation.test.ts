import { describe, expect, it } from "vitest";
import { beneficiarySchema } from "../src/lib/beneficiary-validation";

describe("demo beneficiary input validation", () => {
  it("accepts a named internal account with a six-digit OTP", () => {
    expect(beneficiarySchema.safeParse({
      name: "Household account",
      accountNumber: "1234567890",
      otp: "123456",
    }).success).toBe(true);
  });

  it("rejects malformed account numbers and OTPs", () => {
    expect(beneficiarySchema.safeParse({
      name: "Household account",
      accountNumber: "12345",
      otp: "123456",
    }).success).toBe(false);
    expect(beneficiarySchema.safeParse({
      name: "Household account",
      accountNumber: "1234567890",
      otp: "12345x",
    }).success).toBe(false);
  });
});