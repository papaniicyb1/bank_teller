import { BillPaymentType } from "@prisma/client";
import { z } from "zod";

export const billPaymentSchema = z.object({
  sourceAccountNumber: z.string().regex(/^\d{6,20}$/),
  type: z.nativeEnum(BillPaymentType),
  accountReference: z.string().trim().min(2).max(64),
  amount: z.string().max(24),
  otp: z.string().regex(/^\d{6}$/),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9._:-]{16,128}$/),
});
