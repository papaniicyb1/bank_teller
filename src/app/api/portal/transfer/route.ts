import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure } from "@/lib/auth-throttle";
import { parseUsdToMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";
import { transferSchema } from "@/lib/transfer-validation";
import { LedgerOperationError, postTransfer } from "@/server/services/ledger";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  if (session.user.role !== "CUSTOMER") {
    return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = transferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the transfer details and try again." }, { status: 400 });
  }

  let amountMinorUnits: number;
  try {
    amountMinorUnits = parseUsdToMinorUnits(parsed.data.amount);
    if (amountMinorUnits === 0) {
      return NextResponse.json({ error: "Transfer amount must be greater than zero." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Enter a valid USD amount with at most two decimals." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, role: true, status: true, otpEnabled: true, otpSecret: true },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (!user.otpEnabled || !user.otpSecret) {
    return NextResponse.json({ error: "Set up an authenticator before transferring." }, { status: 403 });
  }
  const clientIp = getClientIp(request);
  if (await isLoginThrottled(user.email, clientIp)) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }

  if (!verifyTotp(decryptTotpSecret(user.otpSecret), parsed.data.otp)) {
    await recordLoginFailure(user.email, clientIp);
    return NextResponse.json({ error: "The authenticator code could not be verified." }, { status: 400 });
  }

  const sourceAccount = await prisma.account.findFirst({
    where: {
      number: parsed.data.sourceAccountNumber,
      customer: { userId: session.user.id },
    },
    select: { id: true },
  });
  if (!sourceAccount) {
    return NextResponse.json({ error: "The source account could not be found." }, { status: 404 });
  }

  try {
    const transaction = await postTransfer({
      sourceAccountNumber: parsed.data.sourceAccountNumber,
      destinationAccountNumber: parsed.data.destinationAccountNumber,
      amountMinorUnits,
      initiatedBy: session.user.id,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    await clearLoginFailures(user.email, clientIp);
    return NextResponse.json({
      reference: transaction.reference,
      amountMinorUnits: transaction.amount,
      status: transaction.status,
    });
  } catch (error) {
    if (error instanceof LedgerOperationError) {
      const status = error.code === "ACCOUNT_NOT_FOUND" ? 404 : 409;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("Customer transfer failed", error);
    return NextResponse.json({ error: "The transfer could not be completed." }, { status: 500 });
  }
}
