import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const replySchema = z.object({
  message: z.string().trim().min(10).max(2000),
});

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
    select: { status: true, role: true, customer: { select: { id: true } } },
  });
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (user.role !== "CUSTOMER" || !user.customer) {
    return NextResponse.json({ error: "Customer access is required." }, { status: 403 });
  }
  const customerId = user.customer.id;

  const body: unknown = await request.json().catch(() => null);
  const parsed = replySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Write a message of at least 10 characters." }, { status: 400 });
  }

  const { id } = await params;
  try {
    const created = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.ticket.updateMany({
        where: { id, customerId, status: { not: "CLOSED" } },
        data: { updatedAt: new Date() },
      });
      if (updated.count !== 1) return false;

      await transaction.ticketMessage.create({
        data: {
          ticketId: id,
          authorId: session.user.id,
          body: parsed.data.message,
        },
      });
      return true;
    });
    if (!created) {
      return NextResponse.json({ error: "This ticket is closed or unavailable." }, { status: 409 });
    }
    return NextResponse.json({ status: "SENT" }, { status: 201 });
  } catch (error) {
    console.error("Support ticket reply failed", error);
    return NextResponse.json({ error: "Your reply could not be saved." }, { status: 500 });
  }
}
