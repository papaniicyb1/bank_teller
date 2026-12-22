import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const serviceRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];

export async function GET() {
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

  const tickets = await prisma.ticket.findMany({
    include: {
      customer: { select: { fullName: true, user: { select: { email: true } } } },
      assignee: { select: { email: true } },
      messages: {
        include: { author: { select: { email: true, role: true } } },
        orderBy: { createdAt: "asc" },
        take: 30,
      },
    },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: 100,
  });
  return NextResponse.json(tickets);
}
