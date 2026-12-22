import { z } from "zod";

export const beneficiarySchema = z.object({
  name: z.string().trim().min(2).max(60),
  accountNumber: z.string().regex(/^\d{6,20}$/),
  otp: z.string().regex(/^\d{6}$/),
});