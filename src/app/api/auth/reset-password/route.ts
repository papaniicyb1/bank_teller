import { hash } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { passwordResetCompletionSchema } from "@/lib/auth-validation";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure, recordLoginAuditEvent } from "@/lib/auth-throttle";
import { env } from "@/lib/env";
import { hashPasswordResetToken, PASSWORD_RESET_TOKEN_COOKIE } from "@/lib/password-reset-token";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";

const genericFailure = "The account or authenticator code could not be verified.";
const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/api/auth/reset-password",
};

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = passwordResetCompletionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid authenticator code and password." }, { status: 400 });
  }

  const { otp, password } = parsed.data;
  const clientIp = getClientIp(request);
  const token = request.cookies.get(PASSWORD_RESET_TOKEN_COOKIE)?.value;
  if (!token) {
    return clearResetCookie(NextResponse.json(
      { error: genericFailure },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    ));
  }

  const resetToken = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashPasswordResetToken(token) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      consumedAt: true,
      user: {
        select: { email: true, status: true, otpEnabled: true, otpSecret: true, authVersion: true },
      },
    },
  });
  const now = new Date();
  if (
    !resetToken ||
    resetToken.consumedAt ||
    resetToken.expiresAt <= now ||
    resetToken.user.status !== "ACTIVE" ||
    !resetToken.user.otpEnabled ||
    !resetToken.user.otpSecret
  ) {
    return clearResetCookie(NextResponse.json(
      { error: genericFailure },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    ));
  }

  const { email } = resetToken.user;
  if (await isLoginThrottled(email, clientIp)) {
    await recordLoginAuditEvent(email, clientIp, "LOCKED");
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }

  if (
    !verifyTotp(decryptTotpSecret(resetToken.user.otpSecret), otp)
  ) {
    await recordLoginFailure(email, clientIp);
    await recordLoginAuditEvent(email, clientIp, "FAILED");
    return NextResponse.json({ error: genericFailure }, { status: 400 });
  }

  try {
    const passwordHash = await hash(password, 12);
    const updated = await prisma.$transaction(async (transaction) => {
      const claimedToken = await transaction.passwordResetToken.updateMany({
        where: {
          id: resetToken.id,
          tokenHash: hashPasswordResetToken(token),
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (claimedToken.count !== 1) return false;

      const result = await transaction.user.updateMany({
        where: {
          id: resetToken.userId,
          status: "ACTIVE",
          otpEnabled: true,
          authVersion: resetToken.user.authVersion,
        },
        data: { passwordHash, authVersion: { increment: 1 } },
      });
      if (result.count !== 1) return false;
      await transaction.auditLog.create({
        data: {
          actorId: resetToken.userId,
          action: "PASSWORD_RESET",
          target: `User:${resetToken.userId}`,
          ipAddress: clientIp ?? "unknown",
        },
      });
      return true;
    });
    if (!updated) {
      await recordLoginFailure(email, clientIp);
      await recordLoginAuditEvent(email, clientIp, "FAILED");
      return clearResetCookie(NextResponse.json(
        { error: genericFailure },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      ));
    }

    await clearLoginFailures(email, clientIp);
    return clearResetCookie(NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }));
  } catch (error) {
    console.error("Password reset failed", error);
    return NextResponse.json({ error: "Password reset is temporarily unavailable." }, { status: 500 });
  }
}

function clearResetCookie(response: NextResponse) {
  response.cookies.set(PASSWORD_RESET_TOKEN_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
