import { ApprovalRequestType, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const requestSchema = z.object({
  accountNumber: z.string().regex(/^\d{6,20}$/),
  status: z.enum(["ACTIVE", "FROZEN"]),
  reason: z.string().trim().min(10).max(500),
});

const makerRoles: UserRole[] = ["CUSTOMER_SERVICE", "BRANCH_MANAGER", "SUPER_ADMIN"];
const checkerRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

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
  if (!checkerRoles.includes(user.role)) {
    return NextResponse.json({ error: "Manager approval access is required." }, { status: 403 });
  }

  let accountIds: string[] | undefined;
  if (user.role !== "SUPER_ADMIN") {
    const branchId = user.staff?.branchId;
    if (!branchId) {
      return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });
    }
    accountIds = (await prisma.account.findMany({
      where: { branchId },
      select: { id: true },
    })).map((account) => account.id);
  }
  const approvals = await prisma.approval.findMany({
    where: {
      status: "PENDING",
      ...(accountIds ? { targetId: { in: accountIds } } : {}),
    },
    include: {
      maker: { select: { email: true, role: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(approvals);
}

export async function POST(request: Request) {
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
  if (!makerRoles.includes(user.role)) {
    return NextResponse.json({ error: "You cannot submit account status requests." }, { status: 403 });
  }
  if (user.role !== "SUPER_ADMIN" && !user.staff) {
    return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the account status request details." }, { status: 400 });
  }

  try {
    const approval = await prisma.$transaction(async (transaction) => {
      const account = await transaction.account.findUnique({
        where: { number: parsed.data.accountNumber },
        select: { id: true, status: true, branchId: true },
      });
      if (!account || account.status === "CLOSED" || account.status === parsed.data.status) {
        return null;
      }
      if (user.role !== "SUPER_ADMIN" && account.branchId !== user.staff?.branchId) {
        return null;
      }

      const pendingRequest = await transaction.approval.findFirst({
        where: {
          targetId: account.id,
          requestType: ApprovalRequestType.ACCOUNT_STATUS_CHANGE,
          status: "PENDING",
        },
        select: { id: true },
      });
      if (pendingRequest) return null;

      const created = await transaction.approval.create({
        data: {
          requestType: ApprovalRequestType.ACCOUNT_STATUS_CHANGE,
          makerId: session.user.id,
          targetId: account.id,
          beforeValue: account.status,
          afterValue: parsed.data.status,
          reason: parsed.data.reason,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "ACCOUNT_STATUS_CHANGE_REQUESTED",
          target: `Account:${account.id}`,
          ipAddress: requestIp(request),
        },
      });
      return created;
    });

    if (!approval) {
      return NextResponse.json(
        { error: "The account is closed, already has that status, or has a pending request." },
        { status: 409 },
      );
    }
    return NextResponse.json({ id: approval.id, status: approval.status }, { status: 201 });
  } catch (error) {
    console.error("Account status approval request failed", error);
    return NextResponse.json({ error: "The approval request could not be created." }, { status: 500 });
  }
}
