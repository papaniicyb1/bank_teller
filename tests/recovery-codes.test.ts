import { describe, expect, it } from "vitest";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  isRecoveryCode,
  normalizeRecoveryCode,
  RECOVERY_CODE_COUNT,
} from "../src/lib/recovery-codes";

describe("one-time recovery codes", () => {
  it("generates ten unique high-entropy codes in a readable format", () => {
    const codes = generateRecoveryCodes();

    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT);
    expect(codes.every((code) => /^[A-F0-9]{8}(?:-[A-F0-9]{8}){2}$/.test(code))).toBe(true);
  });

  it("normalizes separators before validating and hashing", () => {
    const formatted = "abcdef12-34567890-ABCDEF12";
    expect(isRecoveryCode(formatted)).toBe(true);
    expect(normalizeRecoveryCode(formatted)).toBe("ABCDEF1234567890ABCDEF12");
    expect(hashRecoveryCode(formatted)).toBe(hashRecoveryCode("ABCDEF1234567890ABCDEF12"));
    expect(isRecoveryCode("abcdef12-34567890")).toBe(false);
  });
});
