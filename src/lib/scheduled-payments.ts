import { ScheduledPaymentFrequency } from "@prisma/client";

export function getNextScheduledDate(
  date: Date,
  frequency: ScheduledPaymentFrequency,
  dayOfMonth = date.getUTCDate(),
): Date | null {
  if (frequency === ScheduledPaymentFrequency.ONCE) return null;

  const month = date.getUTCMonth() + 1;
  const year = date.getUTCFullYear() + Math.floor(month / 12);
  const targetMonth = month % 12;
  const lastDay = new Date(Date.UTC(year, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, targetMonth, Math.min(dayOfMonth, lastDay)));
}

export function scheduledPaymentIdempotencyKey(scheduleId: string, runAt: Date): string {
  return `scheduled:${scheduleId}:${runAt.toISOString().slice(0, 10)}`;
}
