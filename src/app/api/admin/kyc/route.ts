import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const reviewSchema = z.object({
  customerId: z.string().min(1).max(191),
  decision: z.enum(["VERIFIED", "REJECTED", "QUERY"]),
  reason: z.string().trim().min(5).max(500),
});

const reviewRoles: UserRole[] = ["COMPLIANCE_OFFICER", "SUPER_ADMIN"];

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

async function getReviewer(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
}

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await getReviewer(session.user.id);
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (!reviewRoles.includes(user.role)) {
    return NextResponse.json({ error: "Compliance review access is required." }, { status: 403 });
  }

  const customers = await prisma.customer.findMany({
    where: {
      kycStatus: { in: ["PENDING", "QUERY"] },
      ...(user.customer ? { id: { not: user.customer.id } } : {}),
    },
    include: { user: { select: { email: true, phone: true } } },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return NextResponse.json(customers);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await getReviewer(session.user.id);
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (!reviewRoles.includes(user.role)) {
    return NextResponse.json({ error: "Compliance review access is required." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid identity-review decision and reason." }, { status: 400 });
  }
  if (user.customer?.id === parsed.data.customerId) {
    return NextResponse.json({ error: "You cannot review your own customer profile." }, { status: 403 });
  }

  try {
    const updated = await prisma.$transaction(async (transaction) => {
      const result = await transaction.customer.updateMany({
        where: { id: parsed.data.customerId, kycStatus: { in: ["PENDING", "QUERY"] } },
        data: {
          kycStatus: parsed.data.decision,
          kycDecisionReason: parsed.data.reason,
          kycReviewedAt: new Date(),
          kycReviewerId: session.user.id,
        },
      });
      if (result.count !== 1) return false;

      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: `KYC_${parsed.data.decision}`,
          target: `Customer:${parsed.data.customerId}`,
          ipAddress: requestIp(request),
        },
      });
      return true;
    });

    if (!updated) {
      return NextResponse.json({ error: "This customer is no longer awaiting review." }, { status: 409 });
    }
    return NextResponse.json({ status: parsed.data.decision });
  } catch (error) {
    console.error("Identity review failed", error);
    return NextResponse.json({ error: "The identity review could not be saved." }, { status: 500 });
  }
}
