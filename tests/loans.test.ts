import { describe, expect, it } from "vitest";
import { calculateFlatRateSchedule } from "../src/lib/loans";

describe("illustrative loan repayment schedule", () => {
  it("allocates rounded flat-rate interest and makes the last installment reconcile", () => {
    const schedule = calculateFlatRateSchedule(120_000, 12, new Date("2026-01-15T00:00:00.000Z"));

    expect(schedule).toHaveLength(12);
    expect(schedule[0].dueDate.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(schedule.reduce((total, installment) => total + installment.amount, 0)).toBe(134_400);
    expect(schedule.reduce((total, installment) => total + installment.principalAmount, 0)).toBe(120_000);
    expect(schedule.reduce((total, installment) => total + installment.interestAmount, 0)).toBe(14_400);
    expect(schedule.every((installment) => installment.amount === installment.principalAmount + installment.interestAmount)).toBe(true);
    expect(schedule[11].dueDate.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("rejects invalid principal and terms", () => {
    expect(() => calculateFlatRateSchedule(0, 12)).toThrow();
    expect(() => calculateFlatRateSchedule(100_000, 0)).toThrow();
    expect(() => calculateFlatRateSchedule(100_000, 61)).toThrow();
  });
});
