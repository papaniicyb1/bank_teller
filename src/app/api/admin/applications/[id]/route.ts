import { randomInt } from "node:crypto";
import { Prisma, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createUserNotification } from "@/server/services/notifications";

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT", "QUERY"]),
  note: z.string().trim().min(5).max(500),
});

const reviewRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

async function generateAccountNumber(
  transaction: Prisma.TransactionClient,
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = randomInt(1_000_000_000, 10_000_000_000).toString();
    const existing = await transaction.account.findUnique({
      where: { number: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error("Could not allocate a unique account number");
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (!reviewRoles.includes(user.role)) {
    return NextResponse.json({ error: "Manager application review access is required." }, { status: 403 });
  }
  const staffBranchId = user.staff?.branchId;
  if (user.role !== "SUPER_ADMIN" && !staffBranchId) {
    return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid application decision and note." }, { status: 400 });
  }
  const { id } = await params;

  try {
    const outcome = await prisma.$transaction(async (transaction) => {
      const application = await transaction.accountApplication.findUnique({
        where: { id },
        include: { customer: { select: { userId: true, kycStatus: true } } },
      });
      if (!application || !["PENDING", "QUERY"].includes(application.status)) return "NOT_PENDING";
      if (application.customer.userId === session.user.id) return "SELF_REVIEW";
      if (user.role !== "SUPER_ADMIN" && application.branchId !== staffBranchId) return "NO_ACCESS";
      if (parsed.data.decision === "APPROVE" && application.customer.kycStatus !== "VERIFIED") {
        return "KYC_REQUIRED";
      }

      let accountId: string | undefined;
      if (parsed.data.decision === "APPROVE") {
        const accountNumber = await generateAccountNumber(transaction);
        const ledgerAccount = await transaction.ledgerAccount.create({
          data: {
            code: `CUSTOMER:${accountNumber}`,
            name: "Customer deposit account",
            type: "CUSTOMER_DEPOSIT",
            normalSide: "CREDIT",
            balance: 0,
          },
          select: { id: true },
        });
        const account = await transaction.account.create({
          data: {
            number: accountNumber,
            customer: { connect: { id: application.customerId } },
            product: { connect: { id: application.productId } },
            branch: { connect: { id: application.branchId } },
            ledgerAccount: { connect: { id: ledgerAccount.id } },
          },
          select: { id: true },
        });
        accountId = account.id;
      }

      const status =
        parsed.data.decision === "APPROVE"
          ? "APPROVED"
          : parsed.data.decision === "REJECT"
            ? "REJECTED"
            : "QUERY";
      const update = await transaction.accountApplication.updateMany({
        where: { id, status: { in: ["PENDING", "QUERY"] } },
        data: {
          status,
          reviewNote: parsed.data.note,
          reviewedById: session.user.id,
          reviewedAt: new Date(),
          ...(accountId ? { accountId } : {}),
        },
      });
      if (update.count !== 1) {
        throw new Error("Application was reviewed concurrently");
      }
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: `ACCOUNT_APPLICATION_${status}`,
          target: `AccountApplication:${id}`,
          ipAddress: requestIp(request),
        },
      });
      const customerMessage =
        status === "APPROVED"
          ? `Account application ${application.reference} was approved.`
          : status === "REJECTED"
            ? `Account application ${application.reference} was declined.`
            : `A response is requested for account application ${application.reference}.`;
      await createUserNotification(transaction, {
        userId: application.customer.userId,
        category: "ACCOUNT",
        message: customerMessage,
      });
      return status;
    });

    if (outcome === "SELF_REVIEW") {
      return NextResponse.json({ error: "You cannot review your own application." }, { status: 403 });
    }
    if (outcome === "NO_ACCESS") {
      return NextResponse.json({ error: "This application belongs to another branch." }, { status: 403 });
    }
    if (outcome === "NOT_PENDING") {
      return NextResponse.json({ error: "This application is no longer awaiting review." }, { status: 409 });
    }
    if (outcome === "KYC_REQUIRED") {
      return NextResponse.json({ error: "Identity review must be verified before an account can be opened." }, { status: 409 });
    }
    return NextResponse.json({ status: outcome });
  } catch (error) {
    console.error("Account application review failed", error);
    return NextResponse.json({ error: "The application decision could not be saved." }, { status: 500 });
  }
}
