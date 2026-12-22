import { env } from "@/lib/env";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { createApiRateLimitKey, getApiRateLimit } from "./api-rate-limit-policy";

const windowMs = 60_000;
export { isApiRateLimitExempt } from "./api-rate-limit-policy";

export async function consumeApiRateLimit(
  request: Pick<Request, "method" | "headers">,
  now = new Date(),
): Promise<{ allowed: boolean; limit: number; retryAfterSeconds: number }> {
  const limit = getApiRateLimit(request.method);
  const ip = getClientIp(request) ?? "unknown";
  const key = createApiRateLimitKey(ip, request.method, env.AUTH_SECRET);
  const cutoff = new Date(now.getTime() - windowMs);
  const buckets = await prisma.$queryRaw<{ count: number; windowStartedAt: Date }[]>`
    INSERT INTO "ApiRateLimit" ("key", "count", "windowStartedAt", "updatedAt")
    VALUES (${key}, 1, ${now}, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "ApiRateLimit"."windowStartedAt" <= ${cutoff} THEN 1
        ELSE LEAST("ApiRateLimit"."count" + 1, ${limit + 1})
      END,
      "windowStartedAt" = CASE
        WHEN "ApiRateLimit"."windowStartedAt" <= ${cutoff} THEN EXCLUDED."windowStartedAt"
        ELSE "ApiRateLimit"."windowStartedAt"
      END,
      "updatedAt" = EXCLUDED."updatedAt"
    RETURNING "count", "windowStartedAt"
  `;
  const bucket = buckets[0];
  if (!bucket) throw new Error("API rate-limit bucket could not be updated.");

  const resetAt = bucket.windowStartedAt.getTime() + windowMs;
  return {
    allowed: bucket.count <= limit,
    limit,
    retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now.getTime()) / 1000)),
  };
}
