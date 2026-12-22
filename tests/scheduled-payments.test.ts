import { describe, expect, it } from "vitest";
import { ScheduledPaymentFrequency } from "@prisma/client";
import { getNextScheduledDate, scheduledPaymentIdempotencyKey } from "../src/lib/scheduled-payments";

describe("scheduled payments", () => {
  it("returns no recurrence for one-time payments", () => {
    expect(getNextScheduledDate(new Date("2026-12-10T00:00:00.000Z"), ScheduledPaymentFrequency.ONCE)).toBeNull();
  });

  it("clamps monthly dates to the last day of shorter months", () => {
    expect(getNextScheduledDate(new Date("2027-01-31T00:00:00.000Z"), ScheduledPaymentFrequency.MONTHLY)?.toISOString())
      .toBe("2027-02-28T00:00:00.000Z");
    expect(getNextScheduledDate(new Date("2027-02-28T00:00:00.000Z"), ScheduledPaymentFrequency.MONTHLY, 31)?.toISOString())
      .toBe("2027-03-31T00:00:00.000Z");
  });

  it("creates a stable key for each scheduled occurrence", () => {
    expect(scheduledPaymentIdempotencyKey("schedule-id", new Date("2026-12-10T00:00:00.000Z")))
      .toBe("scheduled:schedule-id:2026-12-10");
  });
});
