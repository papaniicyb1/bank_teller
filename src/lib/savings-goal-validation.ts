import { z } from "zod";

export const createSavingsGoalSchema = z.object({
  name: z.string().trim().min(2).max(80),
  targetAmount: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/),
});

export const fundSavingsGoalSchema = z.object({
  accountNumber: z.string().regex(/^\d{6,20}$/),
  amount: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/),
  otp: z.string().regex(/^\d{6}$/),
  requestKey: z.string().min(16).max(128).regex(/^[A-Za-z0-9._:-]+$/),
});
