import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { recoveryCodeRequestSchema } from "@/lib/auth-validation";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginAuditEvent, recordLoginFailure } from "@/lib/auth-throttle";
import { generateRecoveryCodes, hashRecoveryCode } from "@/lib/recovery-codes";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, status: true, otpEnabled: true, otpSecret: true },
  });
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (!user.otpEnabled || !user.otpSecret) {
    return NextResponse.json({ error: "Set up an authenticator before creating recovery codes." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = recoveryCodeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid six-digit authenticator code." }, { status: 400 });
  }

  const clientIp = getClientIp(request);
  if (await isLoginThrottled(user.email, clientIp)) {
    await recordLoginAuditEvent(user.email, clientIp, "LOCKED");
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!verifyTotp(decryptTotpSecret(user.otpSecret), parsed.data.otp)) {
    await recordLoginFailure(user.email, clientIp);
    await recordLoginAuditEvent(user.email, clientIp, "FAILED");
    return NextResponse.json({ error: "The authenticator code could not be verified." }, { status: 400 });
  }

  const activeCodeCount = await prisma.recoveryCode.count({
    where: { userId: session.user.id, usedAt: null, revokedAt: null },
  });
  if (activeCodeCount > 0 && !parsed.data.confirmReplace) {
    return NextResponse.json(
      { error: "Confirm that you have saved the new codes; existing unused codes will be revoked." },
      { status: 409 },
    );
  }

  const codes = generateRecoveryCodes();
  const now = new Date();
  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.recoveryCode.updateMany({
        where: { userId: session.user.id, usedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      await transaction.recoveryCode.createMany({
        data: codes.map((code) => ({
          userId: session.user.id,
          codeHash: hashRecoveryCode(code),
        })),
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "RECOVERY_CODES_GENERATED",
          target: `User:${session.user.id}`,
          ipAddress: clientIp ?? "unknown",
        },
      });
    });
    await clearLoginFailures(user.email, clientIp);
  } catch (error) {
    console.error("Recovery code generation failed", error);
    return NextResponse.json({ error: "Recovery codes could not be created." }, { status: 500 });
  }

  return NextResponse.json(
    { codes, remaining: codes.length },
    { headers: { "Cache-Control": "no-store" } },
  );
}
