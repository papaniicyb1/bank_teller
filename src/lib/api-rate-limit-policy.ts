import { createHmac } from "node:crypto";

const readLimit = 120;
const writeLimit = 30;
const mutatingMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function getApiRateLimit(method: string): number {
  return mutatingMethods.has(method.toUpperCase()) ? writeLimit : readLimit;
}

export function isApiRateLimitExempt(pathname: string): boolean {
  return pathname.startsWith("/api/health/") ||
    pathname === "/api/cron/scheduled-payments";
}

export function createApiRateLimitKey(ip: string, method: string, secret: string): string {
  const scope = mutatingMethods.has(method.toUpperCase()) ? "write" : "read";
  return createHmac("sha256", secret)
    .update(`api:${scope}:${ip.toLowerCase()}`)
    .digest("hex");
}
