import { randomInt } from "node:crypto";
import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createUserNotification } from "@/server/services/notifications";

const decisionSchema = z.object({
  decision: z.enum(["ISSUE", "REJECT"]),
  note: z.string().trim().min(5).max(500),
});
const reviewRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];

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
  if (!reviewRoles.includes(user.role)) return NextResponse.json({ error: "Card-service access is required." }, { status: 403 });
  if (user.role !== "SUPER_ADMIN" && !user.staff?.branchId) return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Provide a valid card decision and note." }, { status: 400 });
  const { id } = await params;

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const card = await transaction.card.findUnique({
        where: { id },
        select: { status: true, account: { select: { branchId: true, customer: { select: { userId: true } } } } },
      });
      if (!card || card.status !== "REQUESTED") return "NOT_REQUESTED" as const;
      if (user.role !== "SUPER_ADMIN" && card.account.branchId !== user.staff!.branchId) return "NO_ACCESS" as const;

      await transaction.card.update({
        where: { id },
        data: {
          status: parsed.data.decision === "ISSUE" ? "ACTIVE" : "REJECTED",
          last4: parsed.data.decision === "ISSUE" ? randomInt(0, 10_000).toString().padStart(4, "0") : "",
          limitPese: parsed.data.decision === "ISSUE" ? 1_000_000 : 0,
          reviewNote: parsed.data.note,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: parsed.data.decision === "ISSUE" ? "CARD_ISSUED" : "CARD_REQUEST_REJECTED",
          target: `Card:${id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
      await createUserNotification(transaction, {
        userId: card.account.customer.userId,
        category: "SERVICE",
        message: parsed.data.decision === "ISSUE" ? "Your demo card request was approved." : "Your demo card request was declined.",
      });
      return "UPDATED" as const;
    });

    if (result === "NOT_REQUESTED") return NextResponse.json({ error: "This card request is no longer awaiting review." }, { status: 409 });
    if (result === "NO_ACCESS") return NextResponse.json({ error: "This request belongs to another branch." }, { status: 403 });
    return NextResponse.json({ status: parsed.data.decision === "ISSUE" ? "ACTIVE" : "REJECTED" });
  } catch (error) {
    console.error("Card review failed", error);
    return NextResponse.json({ error: "The card request could not be reviewed." }, { status: 500 });
  }
}
