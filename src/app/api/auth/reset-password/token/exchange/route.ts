import { NextRequest, NextResponse } from "next/server";
import { passwordResetTokenExchangeSchema } from "@/lib/auth-validation";
import { env } from "@/lib/env";
import {
  hashPasswordResetToken,
  PASSWORD_RESET_TOKEN_COOKIE,
  PASSWORD_RESET_TOKEN_TTL_SECONDS,
} from "@/lib/password-reset-token";
import { prisma } from "@/lib/prisma";

const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/api/auth/reset-password",
};

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = passwordResetTokenExchangeSchema.safeParse(body);
  if (!parsed.success) {
    return clearResetCookie(NextResponse.json(
      { error: "This reset link is invalid or expired." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    ));
  }

  let resetToken;
  try {
    resetToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashPasswordResetToken(parsed.data.token) },
      select: {
        expiresAt: true,
        consumedAt: true,
        user: { select: { status: true, otpEnabled: true } },
      },
    });
  } catch {
    console.error("Password reset email token validation failed");
    return NextResponse.json(
      { error: "Password reset is temporarily unavailable." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (
    !resetToken ||
    resetToken.consumedAt ||
    resetToken.expiresAt <= new Date() ||
    resetToken.user.status !== "ACTIVE" ||
    !resetToken.user.otpEnabled
  ) {
    return clearResetCookie(NextResponse.json(
      { error: "This reset link is invalid or expired." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    ));
  }

  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(PASSWORD_RESET_TOKEN_COOKIE, parsed.data.token, {
    ...cookieOptions,
    maxAge: PASSWORD_RESET_TOKEN_TTL_SECONDS,
  });
  return response;
}

function clearResetCookie(response: NextResponse) {
  response.cookies.set(PASSWORD_RESET_TOKEN_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
