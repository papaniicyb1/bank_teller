import { createHash, randomBytes } from "node:crypto";

export const PASSWORD_RESET_TOKEN_COOKIE = "pm-password-reset";
export const PASSWORD_RESET_TOKEN_TTL_SECONDS = 10 * 60;

export function createPasswordResetToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashPasswordResetToken(token) };
}

export function hashPasswordResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
