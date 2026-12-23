import { describe, expect, it } from "vitest";
import {
  passwordResetCompletionSchema,
  passwordResetTokenExchangeSchema,
  passwordResetTokenSchema,
} from "../src/lib/auth-validation";

describe("password reset validation", () => {
  it("normalizes the email and accepts an authenticator challenge", () => {
    const result = passwordResetTokenSchema.safeParse({
      email: "DEMO@example.test",
      otp: "123456",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("demo@example.test");
  });

  it("accepts a strong password and a fresh authenticator code for token completion", () => {
    expect(passwordResetCompletionSchema.safeParse({
      otp: "123",
      password: "A-strong-demo-password-9",
    }).success).toBe(false);
    expect(passwordResetCompletionSchema.safeParse({
      otp: "123456",
      password: "A-strong-demo-password-9",
    }).success).toBe(true);
  });

  it("accepts only a correctly sized opaque email reset token", () => {
    expect(passwordResetTokenExchangeSchema.safeParse({ token: "a".repeat(43) }).success).toBe(true);
    expect(passwordResetTokenExchangeSchema.safeParse({ token: "short" }).success).toBe(false);
    expect(passwordResetTokenExchangeSchema.safeParse({ token: "a".repeat(44) }).success).toBe(false);
  });
});
