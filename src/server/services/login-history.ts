import type { Prisma } from "@prisma/client";
import { createLoginHistoryData } from "@/lib/device-summary";
import { env } from "@/lib/env";

const loginHistoryRetentionMs = 90 * 24 * 60 * 60 * 1000;
const maxLoginHistoryEntries = 50;

export async function recordSuccessfulLogin(
  transaction: Prisma.TransactionClient,
  input: {
    userId: string;
    userAgent: string | null;
    ip: string | undefined;
  },
): Promise<void> {
  const now = new Date();
  await transaction.loginHistory.create({
    data: {
      ...createLoginHistoryData(input.userId, input.userAgent, input.ip, env.AUTH_SECRET),
      createdAt: now,
    },
  });

  await transaction.loginHistory.deleteMany({
    where: {
      userId: input.userId,
      createdAt: { lt: new Date(now.getTime() - loginHistoryRetentionMs) },
    },
  });

  const excess = await transaction.loginHistory.findMany({
    where: { userId: input.userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: maxLoginHistoryEntries,
    select: { id: true },
  });
  if (excess.length) {
    await transaction.loginHistory.deleteMany({
      where: { id: { in: excess.map(({ id }) => id) } },
    });
  }
}
