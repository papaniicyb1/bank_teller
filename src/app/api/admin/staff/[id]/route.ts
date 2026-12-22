import { UserRole, UserStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const editableRoles: UserRole[] = ["TELLER", "CUSTOMER_SERVICE", "LOAN_OFFICER", "BRANCH_MANAGER", "COMPLIANCE_OFFICER"];
const editableStatuses: UserStatus[] = ["ACTIVE", "DISABLED", "PENDING_OTP"];
const updateSchema = z.object({
  role: z.enum(["TELLER", "CUSTOMER_SERVICE", "LOAN_OFFICER", "BRANCH_MANAGER", "COMPLIANCE_OFFICER"]),
  status: z.enum(["ACTIVE", "DISABLED", "PENDING_OTP"]),
  branchId: z.string().min(1).max(191),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true },
  });
  if (admin?.role !== "SUPER_ADMIN" || admin.status !== "ACTIVE") {
    return NextResponse.json({ error: "Super-admin access is required." }, { status: 403 });
  }
  const body: unknown = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Provide a valid staff role, status and branch." }, { status: 400 });
  const { id } = await params;

  try {
    const staff = await prisma.staff.findUnique({
      where: { id },
      include: { user: { select: { id: true, role: true, status: true } } },
    });
    if (!staff) return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
    if (staff.user.role === "SUPER_ADMIN") return NextResponse.json({ error: "Super-admin accounts cannot be changed here." }, { status: 403 });
    if (!editableRoles.includes(parsed.data.role) || !editableStatuses.includes(parsed.data.status)) {
      return NextResponse.json({ error: "Select a supported role and status." }, { status: 400 });
    }
    const branch = await prisma.branch.findUnique({ where: { id: parsed.data.branchId }, select: { id: true } });
    if (!branch) return NextResponse.json({ error: "Select an existing branch." }, { status: 400 });
    if (staff.user.id === session.user.id) return NextResponse.json({ error: "You cannot change your own staff access." }, { status: 403 });

    await prisma.$transaction(async (transaction) => {
      await transaction.staff.update({ where: { id }, data: { branchId: parsed.data.branchId } });
      await transaction.user.update({ where: { id: staff.user.id }, data: { role: parsed.data.role, status: parsed.data.status } });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "STAFF_ACCESS_UPDATED",
          target: `User:${staff.user.id}`,
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
        },
      });
    });
    return NextResponse.json({ status: "UPDATED" });
  } catch (error) {
    console.error("Staff access update failed", error);
    return NextResponse.json({ error: "Staff access could not be updated." }, { status: 500 });
  }
}
