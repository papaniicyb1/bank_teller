import { describe, expect, it } from "vitest";
import {
  createApiRateLimitKey,
  getApiRateLimit,
  isApiRateLimitExempt,
} from "../src/lib/api-rate-limit-policy";

describe("API rate-limit policy", () => {
  it("uses separate read and mutation buckets with the agreed limits", () => {
    expect(getApiRateLimit("GET")).toBe(120);
    expect(getApiRateLimit("HEAD")).toBe(120);
    expect(getApiRateLimit("POST")).toBe(30);
    expect(getApiRateLimit("DELETE")).toBe(30);
  });

  it("exempts health checks and the secured cron route only", () => {
    expect(isApiRateLimitExempt("/api/health/live")).toBe(true);
    expect(isApiRateLimitExempt("/api/cron/scheduled-payments")).toBe(true);
    expect(isApiRateLimitExempt("/api/portal/transfer")).toBe(false);
    expect(isApiRateLimitExempt("/api/health")).toBe(false);
  });

  it("keeps client IPs pseudonymized and separates read/write buckets", () => {
    const key = createApiRateLimitKey("203.0.113.8", "GET", "a".repeat(32));

    expect(key).not.toContain("203.0.113.8");
    expect(key).toBe(createApiRateLimitKey("203.0.113.8", "HEAD", "a".repeat(32)));
    expect(key).not.toBe(createApiRateLimitKey("203.0.113.8", "POST", "a".repeat(32)));
    expect(key).not.toBe(createApiRateLimitKey("203.0.113.8", "GET", "b".repeat(32)));
  });
});
