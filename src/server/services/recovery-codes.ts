import { hashRecoveryCode, isRecoveryCode } from "@/lib/recovery-codes";
import { prisma } from "@/lib/prisma";
import { recordSuccessfulLogin } from "@/server/services/login-history";

export async function consumeRecoveryCode(input: {
  userId: string;
  code: string;
  userAgent: string | null;
  ip: string | undefined;
}): Promise<boolean> {
  if (!isRecoveryCode(input.code)) return false;

  const codeHash = hashRecoveryCode(input.code);
  const now = new Date();

  return prisma.$transaction(async (transaction) => {
    const code = await transaction.recoveryCode.findUnique({
      where: { userId_codeHash: { userId: input.userId, codeHash } },
      select: { id: true, usedAt: true, revokedAt: true },
    });
    if (!code || code.usedAt || code.revokedAt) return false;

    const consumed = await transaction.recoveryCode.updateMany({
      where: { id: code.id, usedAt: null, revokedAt: null },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) return false;

    await transaction.auditLog.create({
      data: {
        actorId: input.userId,
        action: "RECOVERY_CODE_USED",
        target: `RecoveryCode:${code.id}`,
        ipAddress: input.ip ?? "unknown",
      },
    });
    await recordSuccessfulLogin(transaction, input);
    return true;
  });
}
