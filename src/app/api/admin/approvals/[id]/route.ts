import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().min(5).max(500),
});

const checkerRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];

class ApprovalConflictError extends Error {}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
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
  if (!checkerRoles.includes(user.role)) {
    return NextResponse.json({ error: "Manager approval access is required." }, { status: 403 });
  }
  if (user.role !== "SUPER_ADMIN" && !user.staff) {
    return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid decision and explanation." }, { status: 400 });
  }

  const { id } = await params;
  try {
    const outcome = await prisma.$transaction(async (transaction) => {
      const approval = await transaction.approval.findUnique({ where: { id } });
      if (!approval || approval.status !== "PENDING") return "NOT_PENDING";
      if (approval.makerId === session.user.id) return "SELF_APPROVAL";
      if (approval.requestType !== "ACCOUNT_STATUS_CHANGE") return "UNSUPPORTED";
      if (user.role !== "SUPER_ADMIN") {
        const account = await transaction.account.findUnique({
          where: { id: approval.targetId },
          select: { branchId: true },
        });
        if (!account || account.branchId !== user.staff?.branchId) return "NO_ACCESS";
      }

      const update = await transaction.approval.updateMany({
        where: { id, status: "PENDING", makerId: { not: session.user.id } },
        data: {
          status: parsed.data.decision === "APPROVE" ? "APPROVED" : "REJECTED",
          checkerId: session.user.id,
          decision: parsed.data.note,
          decidedAt: new Date(),
        },
      });
      if (update.count !== 1) return "NOT_PENDING";

      if (parsed.data.decision === "APPROVE") {
        const beforeStatus = approval.beforeValue;
        const afterStatus = approval.afterValue;
        if (
          (beforeStatus !== "ACTIVE" && beforeStatus !== "FROZEN") ||
          (afterStatus !== "ACTIVE" && afterStatus !== "FROZEN")
        ) {
          throw new Error("Approval contains an invalid account status transition");
        }

        const accountUpdate = await transaction.account.updateMany({
          where: { id: approval.targetId, status: beforeStatus },
          data: { status: afterStatus },
        });
        if (accountUpdate.count !== 1) {
          throw new ApprovalConflictError("Account state changed before approval");
        }
      }

      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: parsed.data.decision === "APPROVE" ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED",
          target: `Approval:${approval.id}`,
          ipAddress: requestIp(request),
        },
      });
      return "DECIDED";
    });

    if (outcome === "SELF_APPROVAL") {
      return NextResponse.json({ error: "You cannot decide your own request." }, { status: 403 });
    }
    if (outcome === "NO_ACCESS") {
      return NextResponse.json({ error: "This request belongs to another branch." }, { status: 403 });
    }
    if (outcome === "UNSUPPORTED") {
      return NextResponse.json({ error: "This approval request type is not supported." }, { status: 409 });
    }
    if (outcome !== "DECIDED") {
      return NextResponse.json({ error: "This request is no longer pending." }, { status: 409 });
    }
    return NextResponse.json({ status: parsed.data.decision === "APPROVE" ? "APPROVED" : "REJECTED" });
  } catch (error) {
    if (error instanceof ApprovalConflictError) {
      return NextResponse.json({ error: "The account changed after this request was submitted." }, { status: 409 });
    }
    console.error("Approval decision failed", error);
    return NextResponse.json({ error: "The approval decision could not be recorded." }, { status: 500 });
  }
}
