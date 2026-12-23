import { z } from "zod";

export const serverEnvSchema = z.object({
  DATABASE_URL: z.string().url().refine(
    (value) => value.startsWith("postgresql://") || value.startsWith("postgres://"),
    "Expected a PostgreSQL connection URL",
  ),
  AUTH_URL: z.string().url().optional(),
  AUTH_SECRET: z.string().min(32),
  OTP_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/),
  OTP_ENCRYPTION_KEY_PREVIOUS: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  RESEND_FROM_EMAIL: z.string().email().optional(),
  CRON_SECRET: z.string().min(32).optional(),
  SCHEDULED_PAYMENT_CRON_SECRET: z.string().min(32).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
}).superRefine((value, context) => {
  if (Boolean(value.RESEND_API_KEY) !== Boolean(value.RESEND_FROM_EMAIL)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: [value.RESEND_API_KEY ? "RESEND_FROM_EMAIL" : "RESEND_API_KEY"],
      message: "Set both Resend email variables to enable password reset delivery",
    });
  }
  if (
    value.CRON_SECRET &&
    value.SCHEDULED_PAYMENT_CRON_SECRET &&
    value.CRON_SECRET !== value.SCHEDULED_PAYMENT_CRON_SECRET
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["CRON_SECRET"],
      message: "Use one consistent scheduled processor secret",
    });
  }
  if (value.NODE_ENV === "production" && !value.AUTH_URL) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["AUTH_URL"],
      message: "Set the canonical application origin in production",
    });
  }
  if (value.AUTH_URL) {
    const url = new URL(value.AUTH_URL);
    if (!["http:", "https:"].includes(url.protocol)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["AUTH_URL"],
        message: "Use an HTTP or HTTPS application origin",
      });
    }
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["AUTH_URL"],
        message: "Set AUTH_URL to an origin without credentials, path, query, or fragment",
      });
    }
  }
});

export function parseServerEnv(source: NodeJS.ProcessEnv) {
  const parsed = serverEnvSchema.safeParse(source);
  if (!parsed.success) {
    const invalidKeys = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid server environment configuration: ${invalidKeys.join(", ")}`);
  }
  if (parsed.data.NODE_ENV === "production" && parsed.data.AUTH_URL) {
    const url = new URL(parsed.data.AUTH_URL);
    const localProductionBuild =
      source.NEXT_PHASE === "phase-production-build" &&
      ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    if (url.protocol !== "https:" && !localProductionBuild) {
      throw new Error("Invalid server environment configuration: AUTH_URL");
    }
  }
  return parsed.data;
}
