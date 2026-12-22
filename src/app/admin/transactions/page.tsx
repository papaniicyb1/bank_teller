import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

const allowedRoles: UserRole[] = ["BRANCH_MANAGER", "COMPLIANCE_OFFICER", "SUPER_ADMIN"];

export default async function AdminTransactionsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, status: true, staff: { select: { branchId: true } } },
  });
  if (!user || user.status !== "ACTIVE" || !allowedRoles.includes(user.role)) redirect("/admin");
  if (user.role === "BRANCH_MANAGER" && !user.staff) redirect("/admin");

  const transactions = await prisma.transaction.findMany({
    where:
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
        : undefined,
    include: {
      ledgerEntries: {
        include: {
          ledgerAccount: {
            include: { account: { select: { number: true, branch: { select: { name: true } } } } },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Transaction monitoring</h1>
      <p className="mt-2 text-sm text-zinc-600">Read-only simulated transaction activity for your permitted scope.</p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        {transactions.length ? (
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((transaction) => {
                const account = transaction.ledgerEntries[0]?.ledgerAccount.account;
                return (
                  <tr key={transaction.id} className="border-b border-zinc-100 last:border-0">
                    <td className="px-4 py-3">{transaction.createdAt.toLocaleString()}</td>
                    <td className="px-4 py-3">{transaction.type.toLowerCase().replaceAll("_", " ")}</td>
                    <td className="px-4 py-3 font-mono">{account?.number ?? "—"}</td>
                    <td className="px-4 py-3 font-mono text-xs">{transaction.reference}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatMinorUnits(transaction.amount)}</td>
                    <td className="px-4 py-3">{transaction.status.toLowerCase()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="p-5 text-sm text-zinc-600">No permitted demo transactions were found.</p>
        )}
      </div>
    </section>
  );
}
