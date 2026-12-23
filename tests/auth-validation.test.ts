import { describe, expect, it } from "vitest";
import { loginSchema, registrationSchema } from "../src/lib/auth-validation";

const validRegistration = {
  fullName: "Demo Customer",
  email: "DEMO@example.com",
  phone: "+233200000000",
  dateOfBirth: "1990-01-01",
  address: "Fictional Demo Street, Austin, TX",
  password: "A-strong-demo-password-1",
};

describe("customer registration validation", () => {
  it("normalizes email addresses", () => {
    expect(registrationSchema.parse(validRegistration).email).toBe("demo@example.com");
  });

  it("rejects passwords that exceed bcrypt's UTF-8 byte limit", () => {
    expect(
      registrationSchema.safeParse({
        ...validRegistration,
        password: `${validRegistration.password}${"é".repeat(25)}`,
      }).success,
    ).toBe(false);
  });
});

describe("sign-in second-factor validation", () => {
  const base = {
    email: "person@example.test",
    password: "A-strong-demo-password-1",
  };

  it("accepts six-digit authenticator codes", () => {
    expect(loginSchema.parse({ ...base, otp: "123456" }).otp).toBe("123456");
  });

  it("normalizes formatted recovery codes for one-time lookup", () => {
    expect(loginSchema.parse({ ...base, otp: "abcdef12-34567890-ABCDEF12" }).otp)
      .toBe("ABCDEF1234567890ABCDEF12");
  });

  it("rejects malformed recovery codes", () => {
    expect(loginSchema.safeParse({ ...base, otp: "abcdef-123456" }).success).toBe(false);
  });
});
