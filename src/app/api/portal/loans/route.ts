import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { demoLoanConfig } from "@/config/products";
import { parseUsdToMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { createUserNotification } from "@/server/services/notifications";

const requestSchema = z.object({
  accountId: z.string().min(1).max(191),
  amount: z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/),
  term: z.number().int().min(1).max(60),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const loans = await prisma.loan.findMany({
    where: { customerId: user.customer.id },
    include: { account: { select: { number: true } }, repayments: { orderBy: { dueDate: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(loans);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true, kycStatus: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  if (user.customer.kycStatus !== "VERIFIED") return NextResponse.json({ error: "Identity review must be verified before applying." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Choose an eligible account, amount and term." }, { status: 400 });
  let amountMinorUnits: number;
  try {
    amountMinorUnits = parseUsdToMinorUnits(parsed.data.amount);
  } catch {
    return NextResponse.json({ error: "Enter a valid USD amount with at most two decimals." }, { status: 400 });
  }
  if (amountMinorUnits < 10_000 || amountMinorUnits > 10_000_000) {
    return NextResponse.json({ error: "Demo loan amounts must be between USD 100 and USD 100,000." }, { status: 400 });
  }

  try {
    const loan = await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(Prisma.sql`
        SELECT "id" FROM "Customer" WHERE "id" = ${user.customer!.id} FOR UPDATE
      `);
      const activeLoan = await transaction.loan.findFirst({
        where: { customerId: user.customer!.id, status: { in: ["PENDING", "RECOMMENDED"] } },
        select: { id: true },
      });
      if (activeLoan) return "APPLICATION_EXISTS" as const;
      const account = await transaction.account.findFirst({
        where: { id: parsed.data.accountId, customerId: user.customer!.id, status: "ACTIVE" },
        select: { id: true, branchId: true },
      });
      if (!account) return "ACCOUNT_NOT_FOUND" as const;

      const created = await transaction.loan.create({
        data: {
          customerId: user.customer!.id,
          accountId: account.id,
          branchId: account.branchId,
          amount: amountMinorUnits,
          rate: demoLoanConfig.annualFlatRateBasisPoints,
          term: parsed.data.term,
          status: "PENDING",
        },
        select: { id: true, status: true, amount: true, rate: true, term: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "LOAN_APPLICATION_SUBMITTED",
          target: `Loan:${created.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      await createUserNotification(transaction, {
        userId: session.user.id,
        category: "SERVICE",
        message: "Your simulated loan application was submitted for review.",
      });
      return created;
    });

    if (loan === "APPLICATION_EXISTS") return NextResponse.json({ error: "You already have a loan application awaiting review." }, { status: 409 });
    if (loan === "ACCOUNT_NOT_FOUND") return NextResponse.json({ error: "Select an active account linked to your profile." }, { status: 404 });
    return NextResponse.json(loan, { status: 201 });
  } catch (error) {
    console.error("Loan application submission failed", error);
    return NextResponse.json({ error: "The loan application could not be submitted." }, { status: 500 });
  }
}
