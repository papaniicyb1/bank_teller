import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

const allowedRoles: UserRole[] = ["BRANCH_MANAGER", "SUPER_ADMIN"];

export default async function AdminReportsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE" || !allowedRoles.includes(user.role)) redirect("/admin");
  if (user.role === "BRANCH_MANAGER" && !user.staff) redirect("/admin");

  const where =
    user.role === "BRANCH_MANAGER"
      ? {
          ledgerEntries: {
            some: {
              ledgerAccount: {
                account: { branchId: user.staff?.branchId },
              },
            },
          },
        }
      : undefined;
  const [total, posted, failed, aggregate] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.count({ where: { ...where, status: "POSTED" } }),
    prisma.transaction.count({ where: { ...where, status: "FAILED" } }),
    prisma.transaction.aggregate({ where, _sum: { amount: true } }),
  ]);

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Reports</h1>
      <p className="mt-2 text-sm text-zinc-600">Current simulated transaction totals for your permitted scope.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["All transactions", total.toLocaleString()],
          ["Posted", posted.toLocaleString()],
          ["Failed", failed.toLocaleString()],
          ["Recorded amount", formatMinorUnits(aggregate._sum.amount ?? 0)],
        ].map(([label, value]) => (
          <article key={label} className="rounded-xl border border-zinc-200 bg-white p-5">
            <p className="text-sm text-zinc-500">{label}</p>
            <p className="mt-2 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </div>
      <p className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
        This is a demo summary, not a regulatory report. Export, reconciliation and general-ledger sign-off are not provided.
      </p>
    </section>
  );
}
