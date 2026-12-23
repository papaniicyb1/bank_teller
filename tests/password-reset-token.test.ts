import { describe, expect, it } from "vitest";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  PASSWORD_RESET_TOKEN_TTL_SECONDS,
} from "../src/lib/password-reset-token";

describe("password reset tokens", () => {
  it("creates a random browser token while storing only its one-way hash", () => {
    const first = createPasswordResetToken();
    const second = createPasswordResetToken();

    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.tokenHash).not.toBe(first.token);
    expect(hashPasswordResetToken(first.token)).toBe(first.tokenHash);
    expect(second.tokenHash).not.toBe(first.tokenHash);
  });

  it("expires tokens after ten minutes", () => {
    expect(PASSWORD_RESET_TOKEN_TTL_SECONDS).toBe(10 * 60);
  });
});
