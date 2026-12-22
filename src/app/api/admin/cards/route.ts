import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const reviewRoles: UserRole[] = ["CUSTOMER_SERVICE", "SUPER_ADMIN"];

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") return NextResponse.json({ error: "Your session is no longer active." }, { status: 401 });
  if (!reviewRoles.includes(user.role)) return NextResponse.json({ error: "Card-service access is required." }, { status: 403 });
  if (user.role !== "SUPER_ADMIN" && !user.staff?.branchId) return NextResponse.json({ error: "Your staff branch is not configured." }, { status: 403 });

  const cards = await prisma.card.findMany({
    where: {
      status: "REQUESTED",
      ...(user.role === "SUPER_ADMIN" ? {} : { account: { branchId: user.staff!.branchId } }),
    },
    include: {
      account: {
        select: {
          number: true,
          branch: { select: { name: true } },
          customer: { select: { fullName: true, user: { select: { email: true } } } },
        },
      },
    },
    orderBy: { id: "asc" },
    take: 100,
  });
  return NextResponse.json(cards);
}
