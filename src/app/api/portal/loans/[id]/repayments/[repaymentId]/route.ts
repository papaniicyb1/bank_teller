import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { clearLoginFailures, getClientIp, isLoginThrottled, recordLoginFailure } from "@/lib/auth-throttle";
import { loanRepaymentSchema } from "@/lib/loan-repayment-validation";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";
import { LedgerOperationError } from "@/server/services/ledger";
import { postLoanLedgerMovement } from "@/server/services/loan-ledger";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; repaymentId: string }> },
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
      customer: { select: { id: true } },
    },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  if (!user.otpEnabled || !user.otpSecret) return NextResponse.json({ error: "Set up an authenticator before repaying." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = loanRepaymentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid six-digit authenticator code." }, { status: 400 });
  const clientIp = getClientIp(request);
  if (await isLoginThrottled(user.email, clientIp)) {
    return NextResponse.json({ error: "Too many verification attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!verifyTotp(decryptTotpSecret(user.otpSecret), parsed.data.otp)) {
    await recordLoginFailure(user.email, clientIp);
    return NextResponse.json({ error: "The authenticator code could not be verified." }, { status: 400 });
  }

  const { id, repaymentId } = await params;
  try {
    const outcome = await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(Prisma.sql`
        SELECT "id" FROM "Loan" WHERE "id" = ${id} FOR UPDATE
      `);
      const loan = await transaction.loan.findUnique({
        where: { id },
        include: { repayments: { orderBy: { dueDate: "asc" } } },
      });
      if (!loan) return { kind: "NOT_FOUND" as const };
      if (loan.customerId !== user.customer!.id) return { kind: "NOT_FOUND" as const };
      if (loan.status !== "ACTIVE" || !loan.disbursementTransactionId) return { kind: "NOT_ACTIVE" as const };

      await transaction.$queryRaw(Prisma.sql`
        SELECT "id" FROM "LoanRepayment"
        WHERE "id" = ${repaymentId} AND "loanId" = ${loan.id}
        FOR UPDATE
      `);
      const repayment = loan.repayments.find((entry) => entry.id === repaymentId);
      if (!repayment) return { kind: "INSTALLMENT_NOT_FOUND" as const };
      if (repayment.paidAt && repayment.transactionId) {
        const existing = await transaction.transaction.findUnique({
          where: { id: repayment.transactionId },
          select: { reference: true, amount: true },
        });
        if (existing) return { kind: "ALREADY_PAID" as const, ...existing };
      }
      const nextUnpaid = loan.repayments.find((entry) => !entry.paidAt);
      if (nextUnpaid?.id !== repayment.id) return { kind: "NOT_NEXT" as const };

      const posted = await postLoanLedgerMovement(transaction, {
        kind: "REPAYMENT",
        loanId: loan.id,
        repaymentId: repayment.id,
        initiatedBy: session.user.id,
      });
      const now = new Date();
      const updated = await transaction.loanRepayment.updateMany({
        where: { id: repayment.id, loanId: loan.id, paidAt: null },
        data: { paidAt: now, transactionId: posted.id },
      });
      if (updated.count !== 1) return { kind: "NOT_NEXT" as const };

      const remaining = await transaction.loanRepayment.count({
        where: { loanId: loan.id, paidAt: null },
      });
      if (remaining === 0) {
        await transaction.loan.updateMany({
          where: { id: loan.id, status: "ACTIVE" },
          data: { status: "PAID" },
        });
      }
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "LOAN_REPAYMENT_POSTED",
          target: `Loan:${loan.id}:Repayment:${repayment.id}`,
          ipAddress: clientIp ?? "unknown",
        },
      });
      return { kind: "POSTED" as const, reference: posted.reference, amount: posted.amount };
    });

    await clearLoginFailures(user.email, clientIp);
    if (outcome.kind === "NOT_FOUND" || outcome.kind === "INSTALLMENT_NOT_FOUND") {
      return NextResponse.json({ error: "Loan repayment schedule not found." }, { status: 404 });
    }
    if (outcome.kind === "NOT_ACTIVE") {
      return NextResponse.json({ error: "Only a disbursed demo loan can be repaid." }, { status: 409 });
    }
    if (outcome.kind === "NOT_NEXT") {
      return NextResponse.json({ error: "Pay the earliest unpaid installment first." }, { status: 409 });
    }
    return NextResponse.json({
      reference: outcome.reference,
      amountMinorUnits: outcome.amount,
      status: outcome.kind === "POSTED" ? "POSTED" : "ALREADY_POSTED",
    }, { status: outcome.kind === "POSTED" ? 201 : 200 });
  } catch (error) {
    if (error instanceof LedgerOperationError) {
      const status = error.code === "ACCOUNT_NOT_FOUND" ? 404 : 409;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("Loan repayment failed", error);
    return NextResponse.json({ error: "The simulated repayment could not be completed." }, { status: 500 });
  }
}
