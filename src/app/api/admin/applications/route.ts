import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const reviewRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];

export async function GET() {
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

  const applications = await prisma.accountApplication.findMany({
    where: {
      status: { in: ["PENDING", "QUERY"] },
      ...(staffBranchId ? { branchId: staffBranchId } : {}),
    },
    include: {
      customer: {
        select: {
          id: true,
          fullName: true,
          kycStatus: true,
          user: { select: { id: true, email: true, phone: true } },
        },
      },
      product: { select: { name: true, type: true } },
      branch: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return NextResponse.json(applications);
}
