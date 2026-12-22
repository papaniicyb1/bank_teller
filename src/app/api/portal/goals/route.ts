import { randomUUID } from "node:crypto";
import { LedgerAccountType, LedgerNormalSide } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { parseUsdToMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { createSavingsGoalSchema } from "@/lib/savings-goal-validation";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const goals = await prisma.savingsGoal.findMany({
    where: { customerId: user.customer.id, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(goals.map((goal) => ({
    id: goal.id,
    name: goal.name,
    targetAmount: goal.targetAmount,
    currentAmount: goal.currentAmount,
    status: goal.status,
    createdAt: goal.createdAt.toISOString(),
  })));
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
  if (user.customer.kycStatus !== "VERIFIED") return NextResponse.json({ error: "Verified customer status is required." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = createSavingsGoalSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid goal name and target amount." }, { status: 400 });

  let targetAmount: number;
  try {
    targetAmount = parseUsdToMinorUnits(parsed.data.targetAmount);
    if (targetAmount === 0) return NextResponse.json({ error: "Target amount must be greater than zero." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Enter a valid USD target with at most two decimals." }, { status: 400 });
  }

  try {
    const goal = await prisma.$transaction(async (transaction) => {
      const created = await transaction.savingsGoal.create({
        data: {
          name: parsed.data.name,
          targetAmount,
          customer: { connect: { id: user.customer!.id } },
          ledgerAccount: {
            create: {
              code: `SAVINGS_GOAL:${randomUUID()}`,
              name: `Savings goal: ${parsed.data.name}`,
              type: LedgerAccountType.SAVINGS_GOAL,
              normalSide: LedgerNormalSide.CREDIT,
            },
          },
        },
        select: { id: true, name: true, targetAmount: true, currentAmount: true, status: true, createdAt: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "SAVINGS_GOAL_CREATED",
          target: `SavingsGoal:${created.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      return created;
    });
    return NextResponse.json({
      id: goal.id,
      name: goal.name,
      targetAmount: goal.targetAmount,
      currentAmount: goal.currentAmount,
      status: goal.status,
      createdAt: goal.createdAt.toISOString(),
    }, { status: 201 });
  } catch (error) {
    console.error("Savings goal creation failed", error);
    return NextResponse.json({ error: "The savings goal could not be created." }, { status: 500 });
  }
}
