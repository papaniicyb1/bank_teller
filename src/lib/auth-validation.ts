import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters")
  .max(72, "Password is too long")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/\d/, "Include a number")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Password is too long");

export const registrationSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  dateOfBirth: z.coerce.date().refine((date) => date < new Date(), "Date of birth must be in the past"),
  address: z.string().trim().min(4).max(240),
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(72).refine((value) => new TextEncoder().encode(value).length <= 72),
  otp: z.string()
    .regex(/^(?:\d{6}|(?:[A-Fa-f0-9]{24}|[A-Fa-f0-9]{8}(?:-[A-Fa-f0-9]{8}){2}))$/)
    .transform((value) => value.replaceAll("-", "").toUpperCase()),
});

export const registrationVerificationSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  otp: z.string().regex(/^\d{6}$/),
});

export const passwordResetTokenSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  otp: z.string().regex(/^\d{6}$/),
});

export const passwordResetTokenExchangeSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export const passwordResetCompletionSchema = z.object({
  otp: z.string().regex(/^\d{6}$/),
  password: passwordSchema,
});

export const recoveryCodeRequestSchema = z.object({
  otp: z.string().regex(/^\d{6}$/),
  confirmReplace: z.boolean(),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
