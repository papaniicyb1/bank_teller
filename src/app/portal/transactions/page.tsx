import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export default async function CustomerTransactionsPage() {
  const session = await auth();
  const accounts = session?.user
    ? await prisma.account.findMany({
        where: { customer: { userId: session.user.id } },
        select: { ledgerAccountId: true },
      })
    : [];
  const ledgerIds = accounts.flatMap((account) => account.ledgerAccountId ?? []);
  const transactions = ledgerIds.length
    ? await prisma.transaction.findMany({
        where: { ledgerEntries: { some: { ledgerAccountId: { in: ledgerIds } } } },
        include: {
          ledgerEntries: {
            where: { ledgerAccountId: { in: ledgerIds } },
            include: { ledgerAccount: { include: { account: { select: { number: true } } } } },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    : [];

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Transactions</h1>
      <p className="mt-2 text-slate-600">Your recent simulated account activity.</p>
      <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {transactions.length ? (
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr><th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Type</th><th className="px-4 py-3 font-semibold">Account</th><th className="px-4 py-3 font-semibold">Reference</th><th className="px-4 py-3 text-right font-semibold">Amount</th><th className="px-4 py-3 font-semibold">Status</th></tr>
            </thead>
            <tbody>
              {transactions.map((transaction) => {
                const entry = transaction.ledgerEntries[0];
                const direction = entry?.debit ? "Debit" : "Credit";
                return (
                  <tr key={transaction.id} className="border-b border-slate-100 last:border-0">
                    <td className="whitespace-nowrap px-4 py-3">{transaction.createdAt.toLocaleDateString()}</td>
                    <td className="px-4 py-3">{transaction.type.toLowerCase().replaceAll("_", " ")}</td>
                    <td className="px-4 py-3 font-mono">{entry?.ledgerAccount.account?.number ?? "—"}</td>
                    <td className="px-4 py-3 font-mono text-xs">{transaction.reference}</td>
                    <td className="px-4 py-3 text-right font-semibold">{direction} {formatMinorUnits(transaction.amount)}</td>
                    <td className="px-4 py-3">{transaction.status.toLowerCase()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="p-5 text-sm text-slate-600">No simulated transactions yet.</p>
        )}
      </div>
    </section>
  );
}
