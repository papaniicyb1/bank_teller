import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const updateSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "CLOSED"]).optional(),
  reply: z.string().trim().min(10).max(2000).optional(),
}).refine((value) => value.status !== undefined || value.reply !== undefined);

const serviceRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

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
    select: { role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  }
  if (!serviceRoles.includes(user.role)) {
    return NextResponse.json({ error: "Customer service access is required." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid ticket status or reply." }, { status: 400 });
  }

  const { id } = await params;
  try {
    const updated = await prisma.$transaction(async (transaction) => {
      const ticket = await transaction.ticket.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!ticket) return false;

      await transaction.ticket.update({
        where: { id },
        data: {
          ...(parsed.data.status ? { status: parsed.data.status } : {}),
          assigneeId: session.user.id,
          updatedAt: new Date(),
        },
      });
      if (parsed.data.reply) {
        await transaction.ticketMessage.create({
          data: { ticketId: id, authorId: session.user.id, body: parsed.data.reply },
        });
      }
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: parsed.data.status ? "SUPPORT_TICKET_UPDATED" : "SUPPORT_TICKET_REPLIED",
          target: `Ticket:${id}`,
          ipAddress: requestIp(request),
        },
      });
      return true;
    });

    if (!updated) {
      return NextResponse.json({ error: "This ticket no longer exists." }, { status: 404 });
    }
    return NextResponse.json({ status: "UPDATED" });
  } catch (error) {
    console.error("Support ticket update failed", error);
    return NextResponse.json({ error: "The ticket update could not be saved." }, { status: 500 });
  }
}
