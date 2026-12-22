import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { calculateFlatRateSchedule } from "@/lib/loans";
import { prisma } from "@/lib/prisma";
import { postLoanLedgerMovement } from "@/server/services/loan-ledger";
import { createUserNotification } from "@/server/services/notifications";

const decisionSchema = z.object({
  decision: z.enum(["RECOMMEND", "APPROVE", "REJECT"]),
  note: z.string().trim().min(5).max(500),
});
const loanRoles: UserRole[] = ["LOAN_OFFICER", "BRANCH_MANAGER", "SUPER_ADMIN"];

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (!loanRoles.includes(user.role)) return NextResponse.json({ error: "Loan review access is required." }, { status: 403 });
  if (user.role !== "SUPER_ADMIN" && !user.staff?.branchId) return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Provide a valid loan decision and note." }, { status: 400 });
  if (user.role === "LOAN_OFFICER" && parsed.data.decision === "APPROVE") {
    return NextResponse.json({ error: "A branch manager must approve recommended loans." }, { status: 403 });
  }
  if (user.role === "BRANCH_MANAGER" && parsed.data.decision === "RECOMMEND") {
    return NextResponse.json({ error: "Loan recommendation access is required." }, { status: 403 });
  }
  const { id } = await params;

  try {
    const outcome = await prisma.$transaction(async (transaction) => {
      const loan = await transaction.loan.findUnique({
        where: { id },
        include: { customer: { select: { userId: true, kycStatus: true } } },
      });
      if (!loan) return "NOT_FOUND" as const;
      if (user.role !== "SUPER_ADMIN" && loan.branchId !== user.staff!.branchId) return "NO_ACCESS" as const;
      if (loan.customer.userId === session.user.id) return "SELF_REVIEW" as const;

      const decision = parsed.data.decision;
      if (decision === "RECOMMEND" && (user.role !== "LOAN_OFFICER" && user.role !== "SUPER_ADMIN" || loan.status !== "PENDING")) {
        return "INVALID_STATE" as const;
      }
      if (decision === "APPROVE" && ((user.role !== "BRANCH_MANAGER" && user.role !== "SUPER_ADMIN") || loan.status !== "RECOMMENDED")) {
        return "INVALID_STATE" as const;
      }
      if (decision === "REJECT" && !["PENDING", "RECOMMENDED"].includes(loan.status)) return "INVALID_STATE" as const;
      if (decision === "REJECT" && user.role === "LOAN_OFFICER" && loan.status !== "PENDING") return "INVALID_STATE" as const;
      if (decision === "APPROVE" && loan.customer.kycStatus !== "VERIFIED") return "KYC_REQUIRED" as const;
      if (decision === "APPROVE" && loan.recommendedById === session.user.id) return "SELF_REVIEW" as const;

      let nextStatus = "REJECTED";
      if (decision === "RECOMMEND") nextStatus = "RECOMMENDED";
      if (decision === "APPROVE") nextStatus = "APPROVED";
      const update = await transaction.loan.updateMany({
        where: { id, status: loan.status },
        data: decision === "RECOMMEND"
          ? { status: nextStatus, recommendationNote: parsed.data.note, recommendedById: session.user.id }
          : { status: nextStatus, decisionNote: parsed.data.note, decidedById: session.user.id },
      });
      if (update.count !== 1) return "INVALID_STATE" as const;

      if (decision === "APPROVE") {
        const schedule = calculateFlatRateSchedule(loan.amount, loan.term);
        await transaction.loanRepayment.createMany({
          data: schedule.map((installment) => ({
            loanId: loan.id,
            dueDate: installment.dueDate,
            amount: installment.amount,
            principalAmount: installment.principalAmount,
            interestAmount: installment.interestAmount,
          })),
        });
        const disbursement = await postLoanLedgerMovement(transaction, {
          kind: "DISBURSEMENT",
          loanId: loan.id,
          initiatedBy: session.user.id,
        });
        await transaction.loan.update({
          where: { id: loan.id },
          data: { status: "ACTIVE", disbursementTransactionId: disbursement.id },
        });
      }

      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: `LOAN_${nextStatus}`,
          target: `Loan:${loan.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      await createUserNotification(transaction, {
        userId: loan.customer.userId,
        category: "SERVICE",
        message: decision === "RECOMMEND"
          ? "Your loan application has been recommended for manager review."
          : decision === "APPROVE"
            ? "Your simulated loan was approved and disbursed to your demo account. Repayments are processed from demo funds only."
            : "Your loan application was declined.",
      });
      return nextStatus;
    });

    if (outcome === "NOT_FOUND") return NextResponse.json({ error: "Loan application not found." }, { status: 404 });
    if (outcome === "NO_ACCESS") return NextResponse.json({ error: "This application belongs to another branch." }, { status: 403 });
    if (outcome === "SELF_REVIEW") return NextResponse.json({ error: "A different staff member must approve this application." }, { status: 403 });
    if (outcome === "INVALID_STATE") return NextResponse.json({ error: "This application cannot receive that decision." }, { status: 409 });
    if (outcome === "KYC_REQUIRED") return NextResponse.json({ error: "Identity review must be verified before loan approval." }, { status: 409 });
    return NextResponse.json({ status: outcome });
  } catch (error) {
    console.error("Loan application review failed", error);
    return NextResponse.json({ error: "The loan decision could not be saved." }, { status: 500 });
  }
}
