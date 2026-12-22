import Link from "next/link";
import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

const allowedRoles: UserRole[] = ["CUSTOMER_SERVICE", "BRANCH_MANAGER", "SUPER_ADMIN"];

export default async function AdminAccountsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE" || !allowedRoles.includes(user.role)) redirect("/admin");
  if (user.role !== "SUPER_ADMIN" && !user.staff) redirect("/admin");

  const accounts = await prisma.account.findMany({
    where: user.role === "SUPER_ADMIN" ? undefined : { branchId: user.staff?.branchId },
    include: {
      customer: { select: { fullName: true, user: { select: { email: true } } } },
      product: { select: { name: true } },
      branch: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <section className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Accounts</h1>
          <p className="mt-2 text-sm text-zinc-600">Demo account overview and maker-checker status controls.</p>
        </div>
        <Link className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white" href="/admin/approvals">
          Request or review status change
        </Link>
      </div>
      <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        {accounts.length ? (
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id} className="border-b border-zinc-100 last:border-0">
                  <td className="px-4 py-3">
                    <span className="font-semibold">{account.customer.fullName}</span>
                    <span className="block text-xs text-zinc-500">{account.customer.user.email}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono">{account.number}</span>
                    <span className="block text-xs text-zinc-500">{account.product.name}</span>
                  </td>
                  <td className="px-4 py-3">{account.branch.name}</td>
                  <td className="px-4 py-3">{account.status.toLowerCase()}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatMinorUnits(account.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="p-5 text-sm text-zinc-600">No permitted demo accounts were found.</p>
        )}
      </div>
    </section>
  );
}
