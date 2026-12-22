import Link from "next/link";
import { auth } from "@/auth";
import { formatMinorUnits } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export default function PortalDashboard() {
  return <PortalDashboardContent />;
}

async function PortalDashboardContent() {
  const session = await auth();
  const customer = session?.user
    ? await prisma.customer.findUnique({
        where: { userId: session.user.id },
        include: { accounts: { include: { product: true } } },
      })
    : null;
  const totalBalance = customer?.accounts.reduce((total, account) => total + account.balance, 0) ?? 0;

  return (
    <section className="p-6">
      <h1 className="text-3xl font-bold">Welcome{session?.user.name ? `, ${session.user.name}` : ""}</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Total balance</p>
          <p className="mt-2 text-2xl font-bold">{formatMinorUnits(totalBalance)}</p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Accounts</p>
          <p className="mt-2 text-2xl font-bold">{customer?.accounts.length ?? 0}</p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Security status</p>
          <p className="mt-2 text-lg font-bold text-emerald-800">Authenticator enabled</p>
        </article>
      </div>
      <div className="mt-8 flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold">Your accounts</h2>
        <Link className="text-sm font-semibold text-emerald-800 underline underline-offset-4" href="/portal/accounts">View all accounts</Link>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {customer?.accounts.map((account) => (
          <article key={account.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{account.product.name} · {account.status.toLowerCase()}</p>
            <p className="mt-2 font-mono text-sm">{account.number}</p>
            <p className="mt-3 text-xl font-bold">{formatMinorUnits(account.balance)}</p>
          </article>
        ))}
        {!customer?.accounts.length && (
          <p className="rounded-xl bg-white p-5 text-sm leading-6 text-slate-600 sm:col-span-2">
            No demo accounts are linked yet. Review your application options in the accounts area.
            <Link className="ml-1 font-semibold text-emerald-800 underline underline-offset-4" href="/portal/accounts">View accounts</Link>
          </p>
        )}
      </div>
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">Recent activity</h2>
        <p className="mt-2 text-sm text-slate-600">View your simulated transfers and transactions.</p>
        <Link className="mt-3 inline-block text-sm font-semibold text-emerald-800 underline underline-offset-4" href="/portal/transactions">Go to transactions</Link>
      </section>
    </section>
  );
}
