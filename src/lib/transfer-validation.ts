import { z } from "zod";

export const transferSchema = z.object({
  sourceAccountNumber: z.string().regex(/^\d{6,20}$/),
  destinationAccountNumber: z.string().regex(/^\d{6,20}$/),
  amount: z.string().max(24),
  otp: z.string().regex(/^\d{6}$/),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9._:-]{16,128}$/),
});
