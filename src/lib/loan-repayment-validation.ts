import { z } from "zod";

export const loanRepaymentSchema = z.object({
  otp: z.string().regex(/^\d{6}$/),
});
