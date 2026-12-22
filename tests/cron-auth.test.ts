import { describe, expect, it } from "vitest";
import { hasBearerSecret, isTrustedVercelCronRequest } from "../src/lib/cron-auth";

describe("scheduled processor authorization", () => {
  const secret = "a-separate-test-secret-with-at-least-32-characters";

  it("accepts only the exact bearer secret", () => {
    expect(hasBearerSecret(new Request("https://demo.test", {
      headers: { authorization: `Bearer ${secret}` },
    }), secret)).toBe(true);
    expect(hasBearerSecret(new Request("https://demo.test", {
      headers: { authorization: "Bearer invalid" },
    }), secret)).toBe(false);
    expect(hasBearerSecret(new Request("https://demo.test"), secret)).toBe(false);
  });

  it("recognizes only authenticated Vercel cron invocations", () => {
    const request = new Request("https://demo.test/api/cron", {
      headers: {
        authorization: `Bearer ${secret}`,
        "user-agent": "vercel-cron/1.0",
        "x-vercel-cron-schedule": "*/15 * * * *",
      },
    });
    expect(isTrustedVercelCronRequest(request, secret, true)).toBe(true);
    expect(isTrustedVercelCronRequest(request, secret, false)).toBe(false);
    expect(isTrustedVercelCronRequest(new Request(request.url, {
      headers: { authorization: `Bearer ${secret}` },
    }), secret, true)).toBe(false);
    expect(isTrustedVercelCronRequest(new Request(request.url, {
      headers: {
        authorization: "Bearer invalid",
        "user-agent": "vercel-cron/1.0",
        "x-vercel-cron-schedule": "*/15 * * * *",
      },
    }), secret, true)).toBe(false);
  });
});
