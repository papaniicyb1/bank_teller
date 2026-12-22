import { describe, expect, it } from "vitest";
import { registrationSchema } from "../src/lib/auth-validation";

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
