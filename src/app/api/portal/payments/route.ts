import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getClientIp, isLoginThrottled, recordLoginFailure, clearLoginFailures } from "@/lib/auth-throttle";
import { billPaymentSchema } from "@/lib/bill-payment-validation";
import { parseUsdToMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";
import { LedgerOperationError, postBillPayment } from "@/server/services/ledger";

export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role !== "CUSTOMER") {
    return NextResponse.json({ error: "Customer access is required." }, { status: 401 });
  }
  const payments = await prisma.billPayment.findMany({
    where: { customer: { userId: session.user.id } },
    select: {
      id: true,
      type: true,
      accountReference: true,
      createdAt: true,
      account: { select: { number: true } },
      transaction: { select: { reference: true, amount: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json(payments.map((payment) => ({
    id: payment.id,
    type: payment.type,
    accountReference: payment.accountReference,
    accountNumber: payment.account.number,
    reference: payment.transaction.reference,
    amountMinorUnits: payment.transaction.amount,
    status: payment.transaction.status,
    createdAt: payment.createdAt.toISOString(),
  })));
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user || session.user.role !== "CUSTOMER") {
    return NextResponse.json({ error: "Customer access is required." }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = billPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the bill payment details and try again." }, { status: 400 });
  }

  let amountMinorUnits: number;
  try {
    amountMinorUnits = parseUsdToMinorUnits(parsed.data.amount);
    if (amountMinorUnits === 0) {
      return NextResponse.json({ error: "Payment amount must be greater than zero." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Enter a valid USD amount with at most two decimals." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      email: true,
      role: true,
      status: true,
      otpEnabled: true,
      otpSecret: true,
      customer: { select: { id: true, kycStatus: true } },
    },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (!user.customer || user.customer.kycStatus !== "VERIFIED") {
    return NextResponse.json({ error: "Verified customer status is required for bill payments." }, { status: 403 });
  }
  if (!user.otpEnabled || !user.otpSecret) {
    return NextResponse.json({ error: "Set up an authenticator before making a payment." }, { status: 403 });
  }

  const clientIp = getClientIp(request);
  if (await isLoginThrottled(user.email, clientIp)) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!verifyTotp(decryptTotpSecret(user.otpSecret), parsed.data.otp)) {
    await recordLoginFailure(user.email, clientIp);
    return NextResponse.json({ error: "The authenticator code could not be verified." }, { status: 400 });
  }

  try {
    const transaction = await postBillPayment({
      accountNumber: parsed.data.sourceAccountNumber,
      amountMinorUnits,
      initiatedBy: session.user.id,
      idempotencyKey: parsed.data.idempotencyKey,
      customerId: user.customer.id,
      billerType: parsed.data.type,
      accountReference: parsed.data.accountReference,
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
    console.error("Simulated bill payment failed", error);
    return NextResponse.json({ error: "The payment could not be completed." }, { status: 500 });
  }
}
