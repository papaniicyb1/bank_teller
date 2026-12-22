import { createHmac } from "node:crypto";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { createAuthAuditHashes, createLockWindowKey } from "@/lib/auth-audit";

export { getClientIp } from "@/lib/client-ip";

const windowMs = 15 * 60 * 1000;
const maxEmailAttempts = 5;
const maxIpAttempts = 25;

type ThrottleIdentity = { email: string; ip?: string };
type ThrottleKey = { key: string; maxAttempts: number };

function throttleKeys(identity: ThrottleIdentity): ThrottleKey[] {
  const createKey = (scope: "email" | "ip", value: string) => ({
    key: createHmac("sha256", env.AUTH_SECRET).update(`${scope}:${value.toLowerCase()}`).digest("hex"),
    maxAttempts: scope === "email" ? maxEmailAttempts : maxIpAttempts,
  });
  return [
    createKey("email", identity.email),
    ...(identity.ip ? [createKey("ip", identity.ip)] : []),
  ];
}

export async function isLoginThrottled(email: string, ip?: string): Promise<boolean> {
  const now = Date.now();
  const keys = throttleKeys({ email, ip });
  const attempts = await prisma.authThrottle.findMany({
    where: { key: { in: keys.map(({ key }) => key) } },
    select: { key: true, attempts: true, windowStartedAt: true },
  });
  return attempts.some((attempt) => {
    const config = keys.find(({ key }) => key === attempt.key);
    return config !== undefined &&
      now - attempt.windowStartedAt.getTime() < windowMs &&
      attempt.attempts >= config.maxAttempts;
  });
}

export async function recordLoginAuditEvent(
  email: string,
  ip: string | undefined,
  outcome: "FAILED" | "LOCKED",
): Promise<void> {
  const { identityHash, ipHash } = createAuthAuditHashes(email, ip, env.AUTH_SECRET);
  if (outcome === "FAILED") {
    await prisma.authAttempt.create({
      data: { identityHash, ipHash, outcome },
    });
    return;
  }

  const keys = throttleKeys({ email, ip });
  const attempts = await prisma.authThrottle.findMany({
    where: { key: { in: keys.map(({ key }) => key) } },
    select: { key: true, attempts: true, windowStartedAt: true },
  });
  const now = Date.now();
  const activeWindows = attempts
    .filter((attempt) => {
      const config = keys.find(({ key }) => key === attempt.key);
      return config !== undefined &&
        now - attempt.windowStartedAt.getTime() < windowMs &&
        attempt.attempts >= config.maxAttempts;
    })
    .map((attempt) => `${attempt.key}:${attempt.windowStartedAt.toISOString()}`);
  if (!activeWindows.length) return;
  const lockWindowKey = createLockWindowKey(identityHash, activeWindows, env.AUTH_SECRET);
  await prisma.authAttempt.upsert({
    where: { lockWindowKey },
    create: { identityHash, ipHash, outcome, lockWindowKey },
    update: {},
  });
}

export async function recordLoginFailure(email: string, ip?: string): Promise<void> {
  const now = new Date();
  await Promise.all(throttleKeys({ email, ip }).map(async ({ key }) => {
    const attempt = await prisma.authThrottle.findUnique({ where: { key } });
    if (!attempt || now.getTime() - attempt.windowStartedAt.getTime() >= windowMs) {
      await prisma.authThrottle.upsert({
        where: { key },
        create: { key, attempts: 1, windowStartedAt: now },
        update: { attempts: 1, windowStartedAt: now },
      });
      return;
    }
    await prisma.authThrottle.update({ where: { key }, data: { attempts: { increment: 1 } } });
  }));
}

export async function clearLoginFailures(email: string, ip?: string): Promise<void> {
  const keys = throttleKeys({ email, ip });
  await prisma.authThrottle.deleteMany({ where: { key: { in: keys.map(({ key }) => key) } } });
}
