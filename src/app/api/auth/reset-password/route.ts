import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { passwordResetSchema } from "@/lib/auth-validation";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure } from "@/lib/auth-throttle";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";

const genericFailure = "The account or authenticator code could not be verified.";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = passwordResetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email, authenticator code and password." }, { status: 400 });
  }

  const { email, otp, password } = parsed.data;
  const clientIp = getClientIp(request);
  if (await isLoginThrottled(email, clientIp)) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, status: true, email: true, otpEnabled: true, otpSecret: true, authVersion: true },
  });
  if (
    !user ||
    user.status !== "ACTIVE" ||
    !user.otpEnabled ||
    !user.otpSecret ||
    !verifyTotp(decryptTotpSecret(user.otpSecret), otp)
  ) {
    await recordLoginFailure(email, clientIp);
    return NextResponse.json({ error: genericFailure }, { status: 400 });
  }

  try {
    const passwordHash = await hash(password, 12);
    const updated = await prisma.$transaction(async (transaction) => {
      const result = await transaction.user.updateMany({
        where: {
          id: user.id,
          status: "ACTIVE",
          otpEnabled: true,
          authVersion: user.authVersion,
        },
        data: { passwordHash, authVersion: { increment: 1 } },
      });
      if (result.count !== 1) return false;
      await transaction.auditLog.create({
        data: {
          actorId: user.id,
          action: "PASSWORD_RESET",
          target: `User:${user.id}`,
          ipAddress: clientIp ?? "unknown",
        },
      });
      return true;
    });
    if (!updated) {
      await recordLoginFailure(email, clientIp);
      return NextResponse.json({ error: genericFailure }, { status: 400 });
    }

    await clearLoginFailures(email, clientIp);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Password reset failed", error);
    return NextResponse.json({ error: "Password reset is temporarily unavailable." }, { status: 500 });
  }
}
