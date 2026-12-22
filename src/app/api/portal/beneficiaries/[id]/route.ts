import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (user.role !== "CUSTOMER" || !user.customer) return NextResponse.json({ error: "Customer access is required." }, { status: 403 });

  const { id } = await context.params;
  const beneficiary = await prisma.beneficiary.findFirst({
    where: { id, customerId: user.customer.id },
    select: { id: true },
  });
  if (!beneficiary) return NextResponse.json({ error: "The beneficiary was not found." }, { status: 404 });

  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.beneficiary.delete({ where: { id: beneficiary.id } });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "BENEFICIARY_REMOVED",
          target: `Beneficiary:${beneficiary.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Beneficiary removal failed", error);
    return NextResponse.json({ error: "The beneficiary could not be removed." }, { status: 500 });
  }
}