import { describe, expect, it } from "vitest";
import { parseServerEnv } from "../src/lib/env-schema";

describe("server environment validation", () => {
  it("accepts valid PostgreSQL and cryptographic configuration", () => {
    expect(() => parseServerEnv({
      DATABASE_URL: "postgresql://demo:demo@localhost:5432/bank_teller",
      AUTH_SECRET: "a".repeat(32),
      OTP_ENCRYPTION_KEY: "b".repeat(64),
      NODE_ENV: "test",
    })).not.toThrow();
  });

  it("requires a Resend API key and sender address to be configured together", () => {
    const base: NodeJS.ProcessEnv = {
      DATABASE_URL: "postgresql://demo:demo@localhost:5432/bank_teller",
      AUTH_SECRET: "a".repeat(32),
      OTP_ENCRYPTION_KEY: "b".repeat(64),
      NODE_ENV: "test",
    };
    expect(() => parseServerEnv({ ...base, RESEND_API_KEY: "re_demo" })).toThrow(/RESEND_FROM_EMAIL/);
    expect(() => parseServerEnv({ ...base, RESEND_FROM_EMAIL: "no-reply@example.test" })).toThrow(/RESEND_API_KEY/);
    expect(() => parseServerEnv({
      ...base,
      RESEND_API_KEY: "re_demo",
      RESEND_FROM_EMAIL: "no-reply@example.test",
    })).not.toThrow();
    expect(() => parseServerEnv({
      ...base,
      RESEND_API_KEY: "re_demo",
      RESEND_FROM_EMAIL: "not-an-email",
    })).toThrow(/RESEND_FROM_EMAIL/);
  });

  it("reports invalid variable names without echoing their values", () => {
    expect(() => parseServerEnv({
      DATABASE_URL: "not-a-url-with-secret",
      AUTH_SECRET: "private-value",
      OTP_ENCRYPTION_KEY: "invalid",
      NODE_ENV: "test",
    })).toThrow(/DATABASE_URL, AUTH_SECRET, OTP_ENCRYPTION_KEY/);
    try {
      parseServerEnv({
        DATABASE_URL: "not-a-url-with-secret",
        AUTH_SECRET: "private-value",
        OTP_ENCRYPTION_KEY: "invalid",
        NODE_ENV: "test",
      });
    } catch (error) {
      expect((error as Error).message).not.toContain("private-value");
      expect((error as Error).message).not.toContain("not-a-url-with-secret");
    }
  });

  it("requires a canonical application origin for production and validates the scheduler secret", () => {
    const base: NodeJS.ProcessEnv = {
      DATABASE_URL: "postgresql://demo:demo@localhost:5432/bank_teller",
      AUTH_SECRET: "a".repeat(32),
      OTP_ENCRYPTION_KEY: "b".repeat(64),
      NODE_ENV: "production",
    };
    expect(() => parseServerEnv(base)).toThrow(/AUTH_URL/);
    expect(() => parseServerEnv({
      ...base,
      AUTH_URL: "https://bank.example.test",
      SCHEDULED_PAYMENT_CRON_SECRET: "short",
    })).toThrow(/SCHEDULED_PAYMENT_CRON_SECRET/);
    expect(() => parseServerEnv({
      ...base,
      AUTH_URL: "https://bank.example.test",
      SCHEDULED_PAYMENT_CRON_SECRET: "c".repeat(32),
    })).not.toThrow();
    expect(() => parseServerEnv({
      ...base,
      AUTH_URL: "https://bank.example.test",
      CRON_SECRET: "d".repeat(32),
    })).not.toThrow();
    expect(() => parseServerEnv({
      ...base,
      AUTH_URL: "https://bank.example.test",
      CRON_SECRET: "d".repeat(32),
      SCHEDULED_PAYMENT_CRON_SECRET: "e".repeat(32),
    })).toThrow(/CRON_SECRET/);
    const insecureProduction = {
      ...base,
      AUTH_URL: "http://bank.example.test",
      SCHEDULED_PAYMENT_CRON_SECRET: "c".repeat(32),
    };
    expect(() => parseServerEnv(insecureProduction)).toThrow(/AUTH_URL/);
    expect(() => parseServerEnv({
      ...base,
      AUTH_URL: "http://localhost:3000",
      NEXT_PHASE: "phase-production-build",
    })).not.toThrow();
    expect(() => parseServerEnv({
      ...insecureProduction,
      NEXT_PHASE: "phase-production-build",
    })).toThrow(/AUTH_URL/);
    expect(() => parseServerEnv({
      ...base,
      AUTH_URL: "https://bank.example.test/path",
      SCHEDULED_PAYMENT_CRON_SECRET: "c".repeat(32),
    })).toThrow(/AUTH_URL/);
    expect(() => parseServerEnv({
      ...base,
      AUTH_URL: "ftp://bank.example.test",
      SCHEDULED_PAYMENT_CRON_SECRET: "c".repeat(32),
    })).toThrow(/AUTH_URL/);
  });
});
