import { BillPaymentType, ScheduledPaymentFrequency } from "@prisma/client";
import { z } from "zod";

export const scheduledPaymentSchema = z.object({
  accountNumber: z.string().regex(/^\d{6,20}$/),
  type: z.nativeEnum(BillPaymentType),
  accountReference: z.string().trim().min(2).max(64),
  amount: z.string().max(24),
  frequency: z.nativeEnum(ScheduledPaymentFrequency),
  firstRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  otp: z.string().regex(/^\d{6}$/),
  requestKey: z.string().regex(/^[A-Za-z0-9._:-]{16,128}$/),
});

export const scheduledPaymentActionSchema = z.object({
  action: z.enum(["PAUSE", "RESUME", "CANCEL"]),
});
