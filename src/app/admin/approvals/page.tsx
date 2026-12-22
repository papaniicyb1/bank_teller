import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ApprovalWorkspace } from "@/components/admin/approval-workspace";

const makerRoles: UserRole[] = ["CUSTOMER_SERVICE", "BRANCH_MANAGER", "SUPER_ADMIN"];
const checkerRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];

export default async function ApprovalsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!makerRoles.includes(user.role) && !checkerRoles.includes(user.role)) redirect("/admin");

  if (user.role !== "SUPER_ADMIN" && checkerRoles.includes(user.role) && !user.staff) {
    redirect("/admin");
  }
  const approvals = checkerRoles.includes(user.role)
    ? await prisma.approval.findMany({
        where: { status: "PENDING" },
        include: { maker: { select: { email: true, role: true } } },
        orderBy: { createdAt: "asc" },
      })
    : [];
  const branchAccountIds =
    user.role === "SUPER_ADMIN" || !checkerRoles.includes(user.role)
      ? undefined
      : new Set((await prisma.account.findMany({
          where: { branchId: user.staff?.branchId },
          select: { id: true },
        })).map((account) => account.id));
  const visibleApprovals = approvals.filter((approval) =>
    !branchAccountIds || branchAccountIds.has(approval.targetId),
  );
  const accounts = visibleApprovals.length
    ? await prisma.account.findMany({
        where: { id: { in: visibleApprovals.map((approval) => approval.targetId) } },
        select: { id: true, number: true },
      })
    : [];
  const accountNumbers = new Map(accounts.map((account) => [account.id, account.number]));

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Account status approvals</h1>
      <p className="mt-2 max-w-2xl text-sm text-zinc-600">
        Account freezes and unfreezes require a second staff member to review the request.
      </p>
      <div className="mt-6">
        <ApprovalWorkspace
          canReview={checkerRoles.includes(user.role)}
          approvals={visibleApprovals.map((approval) => ({
            id: approval.id,
            requestType: approval.requestType,
            targetId: approval.targetId,
            accountNumber: accountNumbers.get(approval.targetId) ?? "Unavailable",
            beforeValue: approval.beforeValue,
            afterValue: approval.afterValue,
            reason: approval.reason,
            makerEmail: approval.maker.email,
            makerRole: approval.maker.role,
            createdAt: approval.createdAt.toLocaleString(),
          }))}
        />
      </div>
    </section>
  );
}
