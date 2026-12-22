import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure } from "@/lib/auth-throttle";
import { parseUsdToMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";
import { fundSavingsGoalSchema } from "@/lib/savings-goal-validation";
import { LedgerOperationError, postGoalFunding } from "@/server/services/ledger";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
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
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  if (user.customer.kycStatus !== "VERIFIED") return NextResponse.json({ error: "Verified customer status is required." }, { status: 403 });
  if (!user.otpEnabled || !user.otpSecret) return NextResponse.json({ error: "Set up an authenticator before funding a goal." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = fundSavingsGoalSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the goal funding details and try again." }, { status: 400 });

  let amountMinorUnits: number;
  try {
    amountMinorUnits = parseUsdToMinorUnits(parsed.data.amount);
    if (amountMinorUnits === 0) return NextResponse.json({ error: "Funding amount must be greater than zero." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Enter a valid USD amount with at most two decimals." }, { status: 400 });
  }

  const clientIp = getClientIp(request);
  if (await isLoginThrottled(user.email, clientIp)) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!verifyTotp(decryptTotpSecret(user.otpSecret), parsed.data.otp)) {
    await recordLoginFailure(user.email, clientIp);
    return NextResponse.json({ error: "The authenticator code could not be verified." }, { status: 400 });
  }

  const { id } = await params;
  const goal = await prisma.savingsGoal.findFirst({
    where: { id, customerId: user.customer.id, status: "ACTIVE" },
    select: { id: true, currentAmount: true, targetAmount: true },
  });
  if (!goal) return NextResponse.json({ error: "The savings goal could not be found." }, { status: 404 });
  if (goal.currentAmount + amountMinorUnits > goal.targetAmount) {
    return NextResponse.json({ error: "This funding would exceed the goal target." }, { status: 409 });
  }

  try {
    const transaction = await postGoalFunding({
      accountNumber: parsed.data.accountNumber,
      customerId: user.customer.id,
      goalId: goal.id,
      amountMinorUnits,
      initiatedBy: session.user.id,
      idempotencyKey: parsed.data.requestKey,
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
    console.error("Savings goal funding failed", error);
    return NextResponse.json({ error: "The savings goal could not be funded." }, { status: 500 });
  }
}
