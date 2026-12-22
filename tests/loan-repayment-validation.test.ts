import { describe, expect, it } from "vitest";
import { loanRepaymentSchema } from "../src/lib/loan-repayment-validation";

describe("loanRepaymentSchema", () => {
  it("accepts a six-digit authenticator code", () => {
    expect(loanRepaymentSchema.safeParse({ otp: "123456" }).success).toBe(true);
  });

  it("rejects malformed or missing codes", () => {
    expect(loanRepaymentSchema.safeParse({ otp: "123" }).success).toBe(false);
    expect(loanRepaymentSchema.safeParse({}).success).toBe(false);
  });
});
