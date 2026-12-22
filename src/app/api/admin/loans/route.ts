import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const reviewRoles: UserRole[] = ["LOAN_OFFICER", "BRANCH_MANAGER", "SUPER_ADMIN"];

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (!reviewRoles.includes(user.role)) return NextResponse.json({ error: "Loan review access is required." }, { status: 403 });
  if (user.role !== "SUPER_ADMIN" && !user.staff?.branchId) return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });

  const loans = await prisma.loan.findMany({
    where: {
      status: { in: user.role === "BRANCH_MANAGER" || user.role === "SUPER_ADMIN" ? ["PENDING", "RECOMMENDED"] : ["PENDING"] },
      ...(user.role === "SUPER_ADMIN" ? {} : { branchId: user.staff!.branchId }),
    },
    include: {
      customer: { select: { fullName: true, kycStatus: true, user: { select: { email: true } } } },
      branch: { select: { name: true } },
      account: { select: { number: true } },
      repayments: { orderBy: { dueDate: "asc" } },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return NextResponse.json(loans);
}
