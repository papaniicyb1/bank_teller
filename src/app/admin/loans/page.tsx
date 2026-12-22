import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { LoanQueue } from "@/components/admin/loan-queue";
import { prisma } from "@/lib/prisma";

const reviewRoles: UserRole[] = ["LOAN_OFFICER", "BRANCH_MANAGER", "SUPER_ADMIN"];

export default async function AdminLoansPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (!reviewRoles.includes(user.role)) redirect("/admin");
  if (user.role !== "SUPER_ADMIN" && !user.staff) redirect("/admin");

  const loans = await prisma.loan.findMany({
    where: {
      status: { in: user.role === "LOAN_OFFICER" ? ["PENDING"] : ["PENDING", "RECOMMENDED"] },
      ...(user.role === "SUPER_ADMIN" ? {} : { branchId: user.staff?.branchId }),
    },
    include: {
      customer: { select: { fullName: true, kycStatus: true, user: { select: { email: true } } } },
      branch: { select: { name: true } },
      account: { select: { number: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Loan pipeline</h1>
      <p className="mt-2 text-sm text-zinc-600">Loan officers recommend; a different branch manager approves. Approval creates an illustrative schedule only—not a disbursement.</p>
      <div className="mt-6"><LoanQueue loans={loans} role={user.role} /></div>
    </section>
  );
}
