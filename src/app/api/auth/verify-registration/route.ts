import { NextResponse } from "next/server";
import { registrationVerificationSchema } from "@/lib/auth-validation";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure } from "@/lib/auth-throttle";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = registrationVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and six-digit code." }, { status: 400 });
  }

  const { email, otp } = parsed.data;
  const clientIp = getClientIp(request);
  if (await isLoginThrottled(email, clientIp)) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "PENDING_OTP" || !user.otpSecret) {
    await recordLoginFailure(email, clientIp);
    return NextResponse.json({ error: "The code could not be verified." }, { status: 400 });
  }

  if (!verifyTotp(decryptTotpSecret(user.otpSecret), otp)) {
    await recordLoginFailure(email, clientIp);
    return NextResponse.json({ error: "The code could not be verified." }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { status: "ACTIVE", otpEnabled: true },
  });
  await clearLoginFailures(email, clientIp);
  return NextResponse.json({ ok: true });
}
