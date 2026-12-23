import { createHash, randomBytes } from "node:crypto";

export const RECOVERY_CODE_COUNT = 10;

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const value = randomBytes(12).toString("hex").toUpperCase();
    return `${value.slice(0, 8)}-${value.slice(8, 16)}-${value.slice(16)}`;
  });
}

export function normalizeRecoveryCode(value: string): string {
  return value.replaceAll("-", "").toUpperCase();
}

export function isRecoveryCode(value: string): boolean {
  return /^[A-F0-9]{24}$/.test(normalizeRecoveryCode(value));
}

export function hashRecoveryCode(value: string): string {
  return createHash("sha256").update(normalizeRecoveryCode(value)).digest("hex");
}
