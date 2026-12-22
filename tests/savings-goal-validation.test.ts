import { describe, expect, it } from "vitest";
import {
  createSavingsGoalSchema,
  fundSavingsGoalSchema,
} from "../src/lib/savings-goal-validation";

describe("savings goal validation", () => {
  it("accepts valid goal details", () => {
    expect(createSavingsGoalSchema.safeParse({
      name: "Emergency fund",
      targetAmount: "1000.00",
    }).success).toBe(true);
    expect(fundSavingsGoalSchema.safeParse({
      accountNumber: "1000000001",
      amount: "25.50",
      otp: "123456",
      requestKey: "goal-request-key",
    }).success).toBe(true);
  });

  it("rejects malformed goal details", () => {
    expect(createSavingsGoalSchema.safeParse({
      name: "x",
      targetAmount: "1.234",
    }).success).toBe(false);
    expect(fundSavingsGoalSchema.safeParse({
      accountNumber: "x",
      amount: "25.50",
      otp: "123",
      requestKey: "short",
    }).success).toBe(false);
  });
});
