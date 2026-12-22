import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

const branchScopedRoles: UserRole[] = ["TELLER", "CUSTOMER_SERVICE", "LOAN_OFFICER", "BRANCH_MANAGER"];

export default async function AdminDashboard() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE") redirect("/admin/login");
  if (branchScopedRoles.includes(user.role) && !user.staff) redirect("/admin/login");

  const branchId = user.staff?.branchId;
  const scope =
    user.role === "SUPER_ADMIN" || user.role === "COMPLIANCE_OFFICER"
      ? undefined
      : { branchId };
  const customerScope =
    user.role === "SUPER_ADMIN" || user.role === "COMPLIANCE_OFFICER"
      ? undefined
      : { accounts: { some: { branchId } } };

  const [customerCount, accountCount, postedVolume, pendingApprovals] = await Promise.all([
    prisma.customer.count({ where: customerScope }),
    prisma.account.count({ where: scope }),
    prisma.transaction.aggregate({
      where: {
        status: "POSTED",
        ...(scope
          ? { ledgerEntries: { some: { ledgerAccount: { account: scope } } } }
          : {}),
      },
      _sum: { amount: true },
    }),
    prisma.approval.count({
      where: {
        status: "PENDING",
        ...(scope
          ? {
              targetId: {
                in: (
                  await prisma.account.findMany({
                    where: scope,
                    select: { id: true },
                  })
                ).map((account) => account.id),
              },
            }
          : {}),
      },
    }),
  ]);

  const cards = [
    ["Customers", customerCount.toLocaleString()],
    ["Active accounts", accountCount.toLocaleString()],
    ["Posted volume", formatMinorUnits(postedVolume._sum.amount ?? 0)],
    ["Pending approvals", pendingApprovals.toLocaleString()],
  ];

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Operations dashboard</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <article key={label} className="rounded-xl border border-zinc-200 bg-white p-5">
            <p className="text-sm text-zinc-500">{label}</p>
            <p className="mt-2 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
