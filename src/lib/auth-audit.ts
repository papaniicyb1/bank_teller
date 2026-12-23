import { createHmac } from "node:crypto";

export function createAuthAuditHashes(email: string, ip: string | undefined, secret: string) {
  const hash = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  return {
    identityHash: hash(`login:email:${email.trim().toLowerCase()}`),
    ipHash: ip ? hashClientIp(ip, secret) : null,
  };
}

export function hashClientIp(ip: string, secret: string) {
  return createHmac("sha256", secret).update(`login:ip:${ip}`).digest("hex");
}

export function createLockWindowKey(
  identityHash: string,
  windowKeys: string[],
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`login:locked:${identityHash}:${windowKeys.slice().sort().join(":")}`)
    .digest("hex");
}
