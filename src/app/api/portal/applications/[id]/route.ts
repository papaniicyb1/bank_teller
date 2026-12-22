import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const responseSchema = z.object({
  response: z.string().trim().min(10).max(500),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (user.role !== "CUSTOMER" || !user.customer) {
    return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a response of at least 10 characters." }, { status: 400 });
  }

  const { id } = await params;
  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.accountApplication.updateMany({
      where: { id, customerId: user.customer!.id, status: "QUERY" },
      data: {
        status: "PENDING",
        customerResponse: parsed.data.response,
        reviewNote: null,
        reviewedById: null,
        reviewedAt: null,
      },
    });
    if (result.count !== 1) return false;
    await transaction.auditLog.create({
      data: {
        actorId: session.user.id,
        action: "ACCOUNT_APPLICATION_RESPONSE_SUBMITTED",
        target: `AccountApplication:${id}`,
        ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
      },
    });
    return true;
  });
  if (!updated) {
    return NextResponse.json({ error: "This application is not waiting for a response." }, { status: 409 });
  }
  return NextResponse.json({ status: "PENDING" });
}
