import { NextRequest, NextResponse } from "next/server";
import { passwordResetTokenSchema } from "@/lib/auth-validation";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure, recordLoginAuditEvent } from "@/lib/auth-throttle";
import { env } from "@/lib/env";
import {
  createPasswordResetToken,
  PASSWORD_RESET_TOKEN_COOKIE,
  PASSWORD_RESET_TOKEN_TTL_SECONDS,
} from "@/lib/password-reset-token";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";
import { PasswordResetEmailProviderError, sendPasswordResetEmail } from "@/server/services/password-reset-email";

const genericFailure = "The account or authenticator code could not be verified.";
const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/api/auth/reset-password",
};

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = passwordResetTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and six-digit authenticator code." }, { status: 400 });
  }

  const { email, otp } = parsed.data;
  const clientIp = getClientIp(request);
  if (await isLoginThrottled(email, clientIp)) {
    await recordLoginAuditEvent(email, clientIp, "LOCKED");
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, status: true, otpEnabled: true, otpSecret: true },
  });
  if (
    !user ||
    user.status !== "ACTIVE" ||
    !user.otpEnabled ||
    !user.otpSecret ||
    !verifyTotp(decryptTotpSecret(user.otpSecret), otp)
  ) {
    await recordLoginFailure(email, clientIp);
    await recordLoginAuditEvent(email, clientIp, "FAILED");
    return NextResponse.json({ error: genericFailure }, { status: 400 });
  }

  const resendApiKey = env.RESEND_API_KEY;
  const resendFromEmail = env.RESEND_FROM_EMAIL;
  const emailDeliveryEnabled = Boolean(resendApiKey && resendFromEmail);
  const now = new Date();
  if (emailDeliveryEnabled) {
    let recentToken: { id: string } | null;
    try {
      recentToken = await prisma.passwordResetToken.findFirst({
        where: {
          userId: user.id,
          createdAt: { gt: new Date(now.getTime() - 60_000) },
        },
        select: { id: true },
      });
    } catch {
      console.error("Recent password reset email check failed");
      return NextResponse.json({ error: "Password reset is temporarily unavailable." }, { status: 500 });
    }
    if (recentToken) {
      return NextResponse.json(
        { error: "A reset email was sent recently. Wait one minute before requesting another." },
        { status: 429 },
      );
    }
  }

  const { token, tokenHash } = createPasswordResetToken();
  let resetTokenId: string;
  try {
    resetTokenId = await prisma.$transaction(async (transaction) => {
      await transaction.passwordResetToken.updateMany({
        where: { userId: user.id, consumedAt: null },
        data: { consumedAt: now },
      });
      await transaction.passwordResetToken.deleteMany({
        where: {
          userId: user.id,
          OR: [
            { consumedAt: { not: null } },
            { expiresAt: { lt: now } },
          ],
        },
      });
      const resetToken = await transaction.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(now.getTime() + PASSWORD_RESET_TOKEN_TTL_SECONDS * 1000),
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: user.id,
          action: "PASSWORD_RESET_TOKEN_ISSUED",
          target: `User:${user.id}`,
          ipAddress: clientIp ?? "unknown",
        },
      });
      return resetToken.id;
    });
    await clearLoginFailures(email, clientIp);
  } catch (error) {
    console.error("Password reset token creation failed", error);
    return NextResponse.json({ error: "Password reset is temporarily unavailable." }, { status: 500 });
  }

  if (emailDeliveryEnabled && resendApiKey && resendFromEmail) {
    try {
      await sendPasswordResetEmail({
        apiKey: resendApiKey,
        fromEmail: resendFromEmail,
        appOrigin: env.AUTH_URL ?? request.nextUrl.origin,
        recipient: user.email,
        token,
      });
    } catch (error) {
      try {
        await prisma.$transaction(async (transaction) => {
          await transaction.passwordResetToken.updateMany({
            where: { id: resetTokenId, consumedAt: null },
            data: { consumedAt: new Date() },
          });
          await transaction.auditLog.create({
            data: {
              actorId: user.id,
              action: "PASSWORD_RESET_EMAIL_FAILED",
              target: `User:${user.id}`,
              ipAddress: clientIp ?? "unknown",
            },
          });
        });
      } catch {
        console.error("Password reset email failed and its token could not be revoked");
        return NextResponse.json({ error: "Password reset is temporarily unavailable." }, { status: 500 });
      }

      if (error instanceof PasswordResetEmailProviderError) {
        console.error("Password reset email provider rejected the message", { status: error.status });
      } else {
        console.error("Password reset email delivery failed");
      }
      return NextResponse.json(
        { error: "Password reset email could not be sent. Please try again later." },
        { status: 503 },
      );
    }
  }

  const response = NextResponse.json(
    { ok: true, emailSent: emailDeliveryEnabled },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (!emailDeliveryEnabled) {
    response.cookies.set(PASSWORD_RESET_TOKEN_COOKIE, token, {
      ...cookieOptions,
      maxAge: PASSWORD_RESET_TOKEN_TTL_SECONDS,
    });
  } else {
    response.cookies.set(PASSWORD_RESET_TOKEN_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  }
  return response;
}
