import { describe, expect, it } from "vitest";
import {
  createTotp,
  createTotpSecret,
  decryptTotpSecret,
  encryptTotpSecret,
  verifyTotp,
} from "../src/lib/security/totp";

describe("authenticator OTP", () => {
  it("matches the RFC TOTP test vector", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(createTotp(secret, 59_000)).toBe("287082");
  });

  it("accepts the current code and rejects malformed or incorrect codes", () => {
    const secret = createTotpSecret();
    const now = 1_700_000_000_000;
    expect(verifyTotp(secret, createTotp(secret, now), now)).toBe(true);
    expect(verifyTotp(secret, "123", now)).toBe(false);
    expect(verifyTotp(secret, "000000", now)).toBe(false);
  });

  it("encrypts and decrypts enrollment secrets with authenticated encryption", () => {
    const previousKey = process.env.OTP_ENCRYPTION_KEY;
    process.env.OTP_ENCRYPTION_KEY = "a".repeat(64);
    try {
      const secret = createTotpSecret();
      const encrypted = encryptTotpSecret(secret);
      expect(encrypted).not.toContain(secret);
      expect(decryptTotpSecret(encrypted)).toBe(secret);
      const parts = encrypted.split(".");
      const tag = Buffer.from(parts[1], "base64url");
      tag[0] ^= 1;
      parts[1] = tag.toString("base64url");
      expect(() => decryptTotpSecret(parts.join("."))).toThrow();
    } finally {
      if (previousKey === undefined) delete process.env.OTP_ENCRYPTION_KEY;
      else process.env.OTP_ENCRYPTION_KEY = previousKey;
    }
  });

  it("decrypts existing enrollments during staged key rotation", () => {
    const previousCurrent = process.env.OTP_ENCRYPTION_KEY;
    const previousFallback = process.env.OTP_ENCRYPTION_KEY_PREVIOUS;
    process.env.OTP_ENCRYPTION_KEY = "b".repeat(64);
    delete process.env.OTP_ENCRYPTION_KEY_PREVIOUS;
    const secret = createTotpSecret();
    const encryptedWithOldKey = encryptTotpSecret(secret);

    process.env.OTP_ENCRYPTION_KEY = "c".repeat(64);
    process.env.OTP_ENCRYPTION_KEY_PREVIOUS = "b".repeat(64);
    try {
      expect(decryptTotpSecret(encryptedWithOldKey)).toBe(secret);
      const encryptedWithNewKey = encryptTotpSecret(secret);
      delete process.env.OTP_ENCRYPTION_KEY_PREVIOUS;
      expect(decryptTotpSecret(encryptedWithNewKey)).toBe(secret);
    } finally {
      if (previousCurrent === undefined) delete process.env.OTP_ENCRYPTION_KEY;
      else process.env.OTP_ENCRYPTION_KEY = previousCurrent;
      if (previousFallback === undefined) delete process.env.OTP_ENCRYPTION_KEY_PREVIOUS;
      else process.env.OTP_ENCRYPTION_KEY_PREVIOUS = previousFallback;
    }
  });
});
