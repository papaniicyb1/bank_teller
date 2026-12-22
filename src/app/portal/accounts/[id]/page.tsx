import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export default async function CustomerAccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;
  const account = await prisma.account.findFirst({
    where: { id, customer: { userId: session.user.id } },
    include: { product: true, branch: true },
  });
  if (!account) redirect("/portal/accounts");

  const transactions = account.ledgerAccountId
    ? await prisma.transaction.findMany({
        where: {
          ledgerEntries: {
            some: { ledgerAccountId: account.ledgerAccountId },
          },
        },
        include: {
          ledgerEntries: {
            where: { ledgerAccountId: account.ledgerAccountId },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    : [];

  return (
    <section className="p-6">
      <p className="text-sm text-slate-500">{account.branch.name} · {account.status.toLowerCase()}</p>
      <h1 className="mt-1 text-3xl font-bold">{account.product.name}</h1>
      <p className="mt-2 font-mono text-sm text-slate-600">{account.number}</p>
      <div className="mt-6 rounded-xl bg-emerald-900 p-6 text-white">
        <p className="text-sm text-emerald-100">Available simulated balance</p>
        <p className="mt-2 text-3xl font-bold">{formatMinorUnits(account.balance)}</p>
      </div>

      <h2 className="mt-8 text-xl font-bold">Recent activity</h2>
      <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {transactions.length ? (
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((transaction) => {
                const entry = transaction.ledgerEntries[0];
                const direction = entry?.debit ? "Debit" : "Credit";
                return (
                  <tr key={transaction.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3">{transaction.createdAt.toLocaleDateString()}</td>
                    <td className="px-4 py-3">{transaction.type.toLowerCase().replaceAll("_", " ")}</td>
                    <td className="px-4 py-3 font-mono text-xs">{transaction.reference}</td>
                    <td className="px-4 py-3 text-right font-semibold">{direction} {formatMinorUnits(transaction.amount)}</td>
                    <td className="px-4 py-3">{transaction.status.toLowerCase()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="p-5 text-sm text-slate-600">No simulated activity for this account yet.</p>
        )}
      </div>
    </section>
  );
}
