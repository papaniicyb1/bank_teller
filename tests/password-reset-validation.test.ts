import { describe, expect, it } from "vitest";
import { passwordResetSchema } from "../src/lib/auth-validation";

describe("passwordResetSchema", () => {
  it("normalizes the email and accepts a strong password with OTP", () => {
    const result = passwordResetSchema.safeParse({
      email: "DEMO@example.test",
      otp: "123456",
      password: "A-strong-demo-password-9",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("demo@example.test");
  });

  it("rejects weak passwords and malformed codes", () => {
    expect(passwordResetSchema.safeParse({
      email: "demo@example.test",
      otp: "123",
      password: "weak",
    }).success).toBe(false);
  });
});
